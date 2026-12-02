// Claude 101 - responses API (Cloudflare Worker + D1)
//
// POST   /api/respond           {question, kind: "poll"|"text", value, name?}  -> store a response
// GET    /api/results/:q        -> poll counts for question q
// GET    /api/questions         -> every question id with counts       (admin page)
// GET    /api/responses/:q      -> all responses for q                 (admin page)
// DELETE /api/responses/:q      -> delete all responses for q          (admin page)
// DELETE /api/response/:id      -> delete one response                 (admin page)
//
// The admin endpoints are intentionally open (no password), as requested for the
// class admin page. Anyone who finds the API can read names/answers and delete them.

const ALLOWED_ORIGINS = [
  "https://ophirmil12.github.io",
  "http://localhost:8000",
  "http://127.0.0.1:8000",
];

// Questions that only accept answers from a given time (ISO, with time zone).
const OPENS = {
  "l4-topic": "2026-12-24T16:15:00+02:00",
  "l4-topic-other": "2026-12-24T16:15:00+02:00",
};

const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const MAX_VALUE = 2000;
const MAX_NAME = 80;

function cors(request) {
  const origin = request.headers.get("Origin") || "";
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}

function json(request, data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...cors(request) },
  });
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { headers: cors(request) });

    const url = new URL(request.url);
    const parts = url.pathname.split("/").filter(Boolean); // ["api", "results", "q1"]
    if (parts[0] !== "api") return json(request, { error: "not found" }, 404);
    const route = request.method + " " + (parts[1] || "");

    try {
      if (route === "POST respond") {
        const body = await request.json().catch(() => null);
        if (!body) return json(request, { error: "bad json" }, 400);
        const question = String(body.question || "");
        const kind = body.kind === "poll" ? "poll" : body.kind === "text" ? "text" : null;
        // Poll votes may carry several choices: {values: [...]}. They are stored as one row
        // per choice with the same timestamp + name, so they count as one voter.
        const raw = kind === "poll" && Array.isArray(body.values) ? body.values : [body.value];
        const values = [...new Set(raw.map(v => String(v || "").trim()))].filter(Boolean);
        const name = String(body.name || "").trim().slice(0, MAX_NAME);
        if (!ID_RE.test(question) || !kind || !values.length || values.length > 20 ||
            values.some(v => v.length > MAX_VALUE)) {
          return json(request, { error: "invalid response" }, 400);
        }
        if (OPENS[question] && Date.now() < Date.parse(OPENS[question])) {
          return json(request, { error: "not open yet" }, 403);
        }
        const now = new Date().toISOString();
        const insert = env.DB.prepare(
          "INSERT INTO responses (question, kind, value, name, created_at) VALUES (?, ?, ?, ?, ?)"
        );
        await env.DB.batch(values.map(v => insert.bind(question, kind, v, name, now)));
        return json(request, { ok: true });
      }

      if (route === "GET results" && ID_RE.test(parts[2] || "")) {
        const { results } = await env.DB.prepare(
          "SELECT value, COUNT(*) AS count FROM responses WHERE question = ? AND kind = 'poll' GROUP BY value ORDER BY count DESC"
        ).bind(parts[2]).all();
        const row = await env.DB.prepare(
          "SELECT COUNT(DISTINCT created_at || '|' || name) AS voters FROM responses WHERE question = ? AND kind = 'poll'"
        ).bind(parts[2]).first();
        return json(request, { question: parts[2], results, voters: row ? row.voters : 0 });
      }

      if (route === "GET questions") {
        const { results } = await env.DB.prepare(
          "SELECT question, kind, COUNT(*) AS count, MAX(created_at) AS last FROM responses GROUP BY question, kind ORDER BY last DESC"
        ).all();
        return json(request, { questions: results });
      }

      if (route === "GET responses" && ID_RE.test(parts[2] || "")) {
        const { results } = await env.DB.prepare(
          "SELECT id, kind, value, name, created_at FROM responses WHERE question = ? ORDER BY created_at DESC"
        ).bind(parts[2]).all();
        return json(request, { question: parts[2], responses: results });
      }

      if (route === "DELETE responses" && ID_RE.test(parts[2] || "")) {
        await env.DB.prepare("DELETE FROM responses WHERE question = ?").bind(parts[2]).run();
        return json(request, { ok: true });
      }

      if (route === "DELETE response" && /^\d+$/.test(parts[2] || "")) {
        await env.DB.prepare("DELETE FROM responses WHERE id = ?").bind(Number(parts[2])).run();
        return json(request, { ok: true });
      }

      return json(request, { error: "not found" }, 404);
    } catch (err) {
      return json(request, { error: "server error" }, 500);
    }
  },
};
