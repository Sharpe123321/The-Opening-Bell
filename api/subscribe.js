// Email signup: POST /api/subscribe with {"email": "..."}.
// Adds the address to the ClueDrop newsletter on beehiiv. The API key never reaches the browser.
// Needs two environment variables in Vercel (Project Settings > Environment Variables):
//   BEEHIIV_API_KEY         an API key from beehiiv (Settings > Integrations > API)
//   BEEHIIV_PUBLICATION_ID  the publication's id, like pub_xxxxxxxx-xxxx-...
// Nothing else is stored or logged here.
"use strict";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

function readBody(req) {
  if (req.body && typeof req.body === "object") return Promise.resolve(req.body);
  if (typeof req.body === "string") return Promise.resolve(JSON.parse(req.body || "{}"));
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", c => { raw += c; if (raw.length > 4096) reject(new Error("too large")); });
    req.on("end", () => { try { resolve(JSON.parse(raw || "{}")); } catch (e) { reject(e); } });
    req.on("error", reject);
  });
}

module.exports = async (req, res) => {
  // GET tells the page whether signups are set up, so it can hide the form until they are.
  if (req.method === "GET") return send(res, 200, { ready: !!(process.env.BEEHIIV_API_KEY && process.env.BEEHIIV_PUBLICATION_ID) });
  if (req.method !== "POST") { res.setHeader("Allow", "GET, POST"); return send(res, 405, { error: "Use POST." }); }

  let body;
  try { body = await readBody(req); } catch (e) { return send(res, 400, { error: "Couldn’t read that. Try again." }); }
  const email = String(body.email || "").trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 254) return send(res, 400, { error: "Enter an email address like you@example.com." });

  const key = process.env.BEEHIIV_API_KEY, pub = process.env.BEEHIIV_PUBLICATION_ID;
  if (!key || !pub) return send(res, 503, { error: "Signups aren’t open yet. Check back soon." });

  try {
    const r = await fetch("https://api.beehiiv.com/v2/publications/" + encodeURIComponent(pub) + "/subscriptions", {
      method: "POST",
      headers: { "Authorization": "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        reactivate_existing: false,
        send_welcome_email: true,
        utm_source: "cluedrop",
        utm_medium: "website",
        referring_site: "https://cluedrop.vercel.app"
      })
    });
    if (!r.ok) return send(res, 502, { error: "Couldn’t subscribe right now. Try again in a minute." });
    return send(res, 200, { ok: true });
  } catch (e) {
    return send(res, 502, { error: "Couldn’t subscribe right now. Try again in a minute." });
  }
};
