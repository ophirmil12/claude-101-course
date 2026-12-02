// Polls and text questions, backed by the Cloudflare Worker in worker/.
//
// Poll:  <div class="poll" data-question="my-poll-id" data-options="Yes|No|Not sure">Question text?</div>
// Text:  <div class="ask"  data-question="my-text-id">Question text?</div>
// Vote:  <form class="vote" data-question="id" data-opens="2026-12-24T16:15:00+02:00" hidden> ... </form>
//        (name + radio choices with data-tip; an "Other" choice reveals a text box)
// Question ids: lowercase letters, digits and dashes.
//
// Claude101.init(root, {preview: true}) renders everything without sending
// anything and ignores opening times - used by admin/.

const API = "https://claude-101-responses.ophirmil1234.workers.dev/api";

function store(key, value) {
  try {
    if (value === undefined) return localStorage.getItem(key);
    localStorage.setItem(key, value);
  } catch (e) { return null; }
}

function el(tag, attrs, text) {
  const node = document.createElement(tag);
  Object.entries(attrs || {}).forEach(([k, v]) => node.setAttribute(k, v));
  if (text !== undefined) node.textContent = text;
  return node;
}

// value may be a string, or an array of strings (several choices in one vote)
async function send(question, kind, value, name) {
  const payload = Array.isArray(value) ? { question, kind, values: value, name } : { question, kind, value, name };
  const res = await fetch(API + "/respond", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("failed");
}

// mine: the viewer's own choice(s) - a string or an array
async function showResults(box, question, options, mine) {
  const res = await fetch(API + "/results/" + question);
  const data = await res.json();
  const counts = Object.fromEntries(data.results.map(r => [r.value, r.count]));
  const voters = data.voters || 0;
  const picked = new Set([].concat(mine || []));
  box.replaceChildren();
  options.forEach(opt => {
    const n = counts[opt] || 0;
    const isMine = picked.has(opt);
    const row = el("div", { class: "bar-row" + (isMine ? " mine" : "") });
    const track = el("div", { class: "bar-track" });
    const fill = el("div", { class: "bar-fill" });
    fill.style.width = Math.round((n / (voters || 1)) * 100) + "%";
    track.append(fill);
    row.append(el("div", { class: "bar-label" }, opt + (isMine ? "  (your vote)" : "")), track, el("div", { class: "bar-count" }, String(n)));
    box.append(row);
  });
  box.append(el("p", { class: "widget-note" }, "People voted so far: " + voters));
}

function readVote(question) {
  const v = store("voted:" + question);
  if (!v) return null;
  try { const parsed = JSON.parse(v); return Array.isArray(parsed) ? parsed : v; } catch (e) { return v; }
}

function initPoll(node, preview) {
  const question = node.dataset.question;
  const options = node.dataset.options.split("|").map(s => s.trim()).filter(Boolean);
  node.replaceChildren(el("p", { class: "widget-q" }, node.textContent.trim()));
  const box = el("div", { class: "poll-box" });
  node.append(box);
  const fail = () => box.append(el("p", { class: "widget-note" }, "Could not load results."));

  if (!preview && store("voted:" + question)) {
    showResults(box, question, options, store("voted:" + question)).catch(fail);
    return;
  }
  options.forEach(opt => {
    const btn = el("button", { type: "button", class: "opt" }, opt);
    btn.addEventListener("click", async () => {
      box.querySelectorAll("button").forEach(b => (b.disabled = true));
      try {
        if (!preview) {
          await send(question, "poll", opt);
          store("voted:" + question, opt);
        }
        await showResults(box, question, options, preview ? undefined : opt);
        if (preview) box.append(el("p", { class: "widget-note" }, "Preview - your click was not sent."));
      } catch (e) {
        box.querySelectorAll("button").forEach(b => (b.disabled = false));
        alert("Could not send your vote. Please try again.");
      }
    });
    box.append(btn);
  });
}

function initAsk(node, preview) {
  const question = node.dataset.question;
  node.replaceChildren(el("p", { class: "widget-q" }, node.textContent.trim()));
  const form = el("form", { class: "ask-form" });
  const name = el("input", { type: "text", maxlength: "80", placeholder: "Your name (optional)", "aria-label": "Your name (optional)" });
  name.value = store("name") || "";
  const text = el("textarea", { rows: "3", maxlength: "2000", required: "", placeholder: "Your answer", "aria-label": "Your answer" });
  const btn = el("button", { type: "submit", class: "send" }, "Send");
  const note = el("p", { class: "widget-note", role: "status" });
  form.append(name, text, btn, note);
  node.append(form);

  form.addEventListener("submit", async ev => {
    ev.preventDefault();
    if (!text.value.trim()) return;
    if (preview) { note.textContent = "Preview - nothing was sent."; return; }
    btn.disabled = true;
    note.textContent = "Sending...";
    try {
      await send(question, "text", text.value, name.value);
      store("name", name.value);
      text.value = "";
      note.textContent = "Thanks! Your answer was sent. You can send another one.";
    } catch (e) {
      note.textContent = "Could not send. Please try again.";
    }
    btn.disabled = false;
  });
}

function initVote(form, preview) {
  const question = form.dataset.question;
  const opens = form.dataset.opens ? Date.parse(form.dataset.opens) : 0;
  const boxes = [...form.querySelectorAll('input[name="choice"]')];
  const options = boxes.map(b => b.value);
  const other = form.querySelector(".other-text");
  const note = form.querySelector(".widget-note");
  const box = form.querySelector(".poll-box");
  const button = form.querySelector('button[type="submit"]');
  const nameInput = form.querySelector('input[name="name"]');
  if (nameInput && !preview) nameInput.value = store("name") || "";

  const done = choices => {
    form.querySelectorAll("fieldset, .vote-name, button").forEach(n => (n.hidden = true));
    note.textContent = "Thanks for voting!";
    showResults(box, question, options, choices).catch(() => {});
  };

  // Reveal at the opening time (checks every 20 s, so an open page updates by itself)
  const reveal = () => {
    if (preview || Date.now() >= opens) {
      if (form.hidden) {
        form.hidden = false;
        const card = form.closest("details");
        if (card && !preview) card.open = true;
      }
      return true;
    }
    return false;
  };
  if (!reveal()) {
    const timer = setInterval(() => { if (reveal()) clearInterval(timer); }, 20000);
  }

  if (!preview && readVote(question)) { done(readVote(question)); return; }

  const otherBox = boxes.find(b => b.value === "Other");
  if (otherBox && other) {
    otherBox.addEventListener("change", () => {
      other.hidden = !otherBox.checked;
      other.required = otherBox.checked;
      if (otherBox.checked) other.focus();
    });
  }

  form.addEventListener("submit", async ev => {
    ev.preventDefault();
    const picked = boxes.filter(b => b.checked).map(b => b.value);
    if (!picked.length) { note.textContent = "Please pick at least one option."; return; }
    const name = nameInput ? nameInput.value.trim() : "";
    if (preview) {
      note.textContent = "Preview - your vote was not sent.";
      showResults(box, question, options).catch(() => {});
      return;
    }
    button.disabled = true;
    note.textContent = "Sending...";
    try {
      await send(question, "poll", picked, name);
      if (picked.includes("Other") && other && other.value.trim()) {
        await send(question + "-other", "text", other.value.trim(), name);
      }
      store("voted:" + question, JSON.stringify(picked));
      store("name", name);
      done(picked);
    } catch (e) {
      button.disabled = false;
      note.textContent = "Could not send your vote. Please try again.";
    }
  });
}

window.Claude101 = {
  init(root, opts) {
    const preview = !!(opts && opts.preview);
    root.querySelectorAll(".poll[data-question]").forEach(n => initPoll(n, preview));
    root.querySelectorAll(".ask[data-question]").forEach(n => initAsk(n, preview));
    root.querySelectorAll(".vote[data-question]").forEach(n => initVote(n, preview));
  },
};

if (!document.body.dataset.noAutoInit) window.Claude101.init(document);
