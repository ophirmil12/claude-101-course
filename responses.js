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

async function send(question, kind, value, name) {
  const res = await fetch(API + "/respond", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, kind, value, name }),
  });
  if (!res.ok) throw new Error("failed");
}

async function showResults(box, question, options, mine) {
  const res = await fetch(API + "/results/" + question);
  const data = await res.json();
  const counts = Object.fromEntries(data.results.map(r => [r.value, r.count]));
  const votes = data.results.reduce((s, r) => s + r.count, 0);
  box.replaceChildren();
  options.forEach(opt => {
    const n = counts[opt] || 0;
    const row = el("div", { class: "bar-row" + (opt === mine ? " mine" : "") });
    const track = el("div", { class: "bar-track" });
    const fill = el("div", { class: "bar-fill" });
    fill.style.width = Math.round((n / (votes || 1)) * 100) + "%";
    track.append(fill);
    row.append(el("div", { class: "bar-label" }, opt + (opt === mine ? "  (your vote)" : "")), track, el("div", { class: "bar-count" }, String(n)));
    box.append(row);
  });
  box.append(el("p", { class: "widget-note" }, "Votes so far: " + votes));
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
  const radios = [...form.querySelectorAll('input[type="radio"]')];
  const options = radios.map(r => r.value);
  const other = form.querySelector(".other-text");
  const note = form.querySelector(".widget-note");
  const box = form.querySelector(".poll-box");
  const button = form.querySelector('button[type="submit"]');
  const nameInput = form.querySelector('input[name="name"]');
  if (nameInput && !preview) nameInput.value = store("name") || "";

  const done = choice => {
    form.querySelectorAll("fieldset, .vote-name, button").forEach(n => (n.hidden = true));
    note.textContent = "Thanks for voting!";
    showResults(box, question, options, choice).catch(() => {});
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

  if (!preview && store("voted:" + question)) { done(store("voted:" + question)); return; }

  radios.forEach(r => r.addEventListener("change", () => {
    if (!other) return;
    other.hidden = !(r.checked && r.value === "Other");
    other.required = !other.hidden;
    if (!other.hidden) other.focus();
  }));

  form.addEventListener("submit", async ev => {
    ev.preventDefault();
    const picked = radios.find(r => r.checked);
    if (!picked) return;
    const name = nameInput ? nameInput.value.trim() : "";
    if (preview) {
      note.textContent = "Preview - your vote was not sent.";
      showResults(box, question, options).catch(() => {});
      return;
    }
    button.disabled = true;
    note.textContent = "Sending...";
    try {
      await send(question, "poll", picked.value, name);
      if (picked.value === "Other" && other && other.value.trim()) {
        await send(question + "-other", "text", other.value.trim(), name);
      }
      store("voted:" + question, picked.value);
      store("name", name);
      done(picked.value);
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
