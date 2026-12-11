// Silicon Chai API: a tiny Cloudflare Worker that stores newsletter signups in D1.
// POST /subscribe  {"email": "...", "website": ""}  -> 201 / 200 / 400
// GET  /health                                      -> {"ok": true}

const ALLOWED_ORIGINS = [
  "https://carl6298.github.io",
  "https://silicon-chai.vercel.app",
];

function cors(origin) {
  const ok = ALLOWED_ORIGINS.includes(origin) || /^https:\/\/silicon-chai-[a-z0-9-]+\.vercel\.app$/.test(origin || "");
  return {
    "Access-Control-Allow-Origin": ok ? origin : ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}

function json(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...cors(origin) },
  });
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
    if (url.pathname === "/health") return json({ ok: true }, 200, origin);

    if (url.pathname === "/subscribe" && request.method === "POST") {
      let data;
      try { data = await request.json(); } catch { return json({ error: "Send JSON." }, 400, origin); }

      // Honeypot: real people never fill the hidden "website" field.
      if (data.website) return json({ ok: true }, 200, origin);

      const email = String(data.email || "").trim().toLowerCase();
      if (email.length > 254 || !EMAIL_RE.test(email)) return json({ error: "That email doesn't look right." }, 400, origin);

      const res = await env.DB.prepare(
        "INSERT INTO subscribers (email, created_at) VALUES (?, ?) ON CONFLICT(email) DO NOTHING"
      ).bind(email, new Date().toISOString()).run();

      const isNew = res.meta.changes > 0;
      return json({ ok: true, new: isNew }, isNew ? 201 : 200, origin);
    }

    return json({ error: "Not found." }, 404, origin);
  },
};
