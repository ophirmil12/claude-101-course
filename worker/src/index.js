// Claude 101 - responses API (Cloudflare Worker + D1)
//
// POST /api/respond          {question, kind: "poll"|"text", value, name?}  -> store a response
// GET  /api/results/:q       -> public poll counts for question q
// GET  /api/responses/:q     -> all responses for q   (needs header X-Admin-Key)
// GET  /api/questions        -> list of question ids   (needs header X-Admin-Key)
// DELETE /api/responses/:q   -> clear all responses   (needs header X-Admin-Key)

const ALLOWED_ORIGINS = [
  "https://ophirmil12.github.io",
  "http://localhost:8000",
  "http://127.0.0.1:8000",
];

const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const MAX_VALUE = 2000;
const MAX_NAME = 80;

function cors(request) {
  const origin = request.headers.get("Origin") || "";
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Admin-Key",
    "Vary": "Origin",
  };
}

function json(request, data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...cors(request) },
  });
}

function isAdmin(request, env) {
  const key = request.headers.get("X-Admin-Key") || "";
  return env.ADMIN_KEY && key.length > 0 && key === env.ADMIN_KEY;
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { headers: cors(request) });

    const url = new URL(request.url);
    const parts = url.pathname.split("/").filter(Boolean); // ["api", "results", "q1"]
    if (parts[0] !== "api") return json(request, { error: "not found" }, 404);

    try {
      // Store a response
      if (request.method === "POST" && parts[1] === "respond") {
        const body = await request.json().catch(() => null);
        if (!body) return json(request, { error: "bad json" }, 400);
        const question = String(body.question || "");
        const kind = body.kind === "poll" ? "poll" : body.kind === "text" ? "text" : null;
        const value = String(body.value || "").trim();
        const name = String(body.name || "").trim().slice(0, MAX_NAME);
        if (!ID_RE.test(question) || !kind || !value || value.length > MAX_VALUE) {
          return json(request, { error: "invalid response" }, 400);
        }
        await env.DB.prepare(
          "INSERT INTO responses (question, kind, value, name, created_at) VALUES (?, ?, ?, ?, ?)"
        ).bind(question, kind, value, name, new Date().toISOString()).run();
        return json(request, { ok: true });
      }

      // Public poll counts
      if (request.method === "GET" && parts[1] === "results" && ID_RE.test(parts[2] || "")) {
        const { results } = await env.DB.prepare(
          "SELECT value, COUNT(*) AS count FROM responses WHERE question = ? AND kind = 'poll' GROUP BY value ORDER BY count DESC"
        ).bind(parts[2]).all();
        return json(request, { question: parts[2], results });
      }

      // Admin endpoints
      if (parts[1] === "questions" || parts[1] === "responses") {
        if (!isAdmin(request, env)) return json(request, { error: "unauthorized" }, 401);

        if (request.method === "GET" && parts[1] === "questions") {
          const { results } = await env.DB.prepare(
            "SELECT question, kind, COUNT(*) AS count, MAX(created_at) AS last FROM responses GROUP BY question, kind ORDER BY last DESC"
          ).all();
          return json(request, { questions: results });
        }
        if (parts[1] === "responses" && ID_RE.test(parts[2] || "")) {
          if (request.method === "GET") {
            const { results } = await env.DB.prepare(
              "SELECT id, kind, value, name, created_at FROM responses WHERE question = ? ORDER BY created_at DESC"
            ).bind(parts[2]).all();
            return json(request, { question: parts[2], responses: results });
          }
          if (request.method === "DELETE") {
            await env.DB.prepare("DELETE FROM responses WHERE question = ?").bind(parts[2]).run();
            return json(request, { ok: true });
          }
        }
      }

      return json(request, { error: "not found" }, 404);
    } catch (err) {
      return json(request, { error: "server error" }, 500);
    }
  },
};
