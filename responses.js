// Polls and text questions, backed by the Cloudflare Worker in worker/.
//
// Poll:  <div class="poll" data-question="my-poll-id" data-options="Yes|No|Not sure">Question text?</div>
// Text:  <div class="ask"  data-question="my-text-id">Question text?</div>
// Question ids: lowercase letters, digits and dashes.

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

async function showResults(box, question, options) {
  const res = await fetch(API + "/results/" + question);
  const data = await res.json();
  const counts = Object.fromEntries(data.results.map(r => [r.value, r.count]));
  const votes = data.results.reduce((s, r) => s + r.count, 0);
  const total = votes || 1;
  const mine = store("voted:" + question);
  box.replaceChildren();
  options.forEach(opt => {
    const n = counts[opt] || 0;
    const row = el("div", { class: "bar-row" + (opt === mine ? " mine" : "") });
    const label = el("div", { class: "bar-label" }, opt + (opt === mine ? "  (your vote)" : ""));
    const track = el("div", { class: "bar-track" });
    const fill = el("div", { class: "bar-fill" });
    fill.style.width = Math.round((n / total) * 100) + "%";
    track.append(fill);
    row.append(label, track, el("div", { class: "bar-count" }, String(n)));
    box.append(row);
  });
  box.append(el("p", { class: "widget-note" }, "Votes so far: " + votes));
}

function initPoll(node) {
  const question = node.dataset.question;
  const options = node.dataset.options.split("|").map(s => s.trim()).filter(Boolean);
  const prompt = node.textContent.trim();
  node.replaceChildren(el("p", { class: "widget-q" }, prompt));
  const box = el("div", { class: "poll-box" });
  node.append(box);

  if (store("voted:" + question)) {
    showResults(box, question, options).catch(() => box.append(el("p", { class: "widget-note" }, "Could not load results.")));
    return;
  }
  options.forEach(opt => {
    const btn = el("button", { type: "button", class: "opt" }, opt);
    btn.addEventListener("click", async () => {
      box.querySelectorAll("button").forEach(b => (b.disabled = true));
      try {
        await send(question, "poll", opt);
        store("voted:" + question, opt);
        await showResults(box, question, options);
      } catch (e) {
        box.querySelectorAll("button").forEach(b => (b.disabled = false));
        alert("Could not send your vote. Please try again.");
      }
    });
    box.append(btn);
  });
}

function initAsk(node) {
  const question = node.dataset.question;
  const prompt = node.textContent.trim();
  node.replaceChildren(el("p", { class: "widget-q" }, prompt));
  const form = el("form", { class: "ask-form" });
  const name = el("input", { type: "text", maxlength: "80", placeholder: "Your name (optional)", "aria-label": "Your name (optional)" });
  name.value = store("name") || "";
  const text = el("textarea", { rows: "3", maxlength: "2000", required: "", placeholder: "Your answer", "aria-label": "Your answer" });
  const btn = el("button", { type: "submit", class: "send" }, "Send");
  const note = el("p", { class: "widget-note" });
  form.append(name, text, btn, note);
  node.append(form);

  form.addEventListener("submit", async ev => {
    ev.preventDefault();
    if (!text.value.trim()) return;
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

document.querySelectorAll(".poll[data-question]").forEach(initPoll);
document.querySelectorAll(".ask[data-question]").forEach(initAsk);
