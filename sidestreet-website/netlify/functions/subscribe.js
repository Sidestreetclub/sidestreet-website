// Sidestreet.club waitlist: sends the address to Brevo with double opt-in.
// The API key lives in the Netlify environment variable BREVO_API_KEY.
const LIST_ID = 3;       // Brevo list "Waitlist"
const TEMPLATE_ID = 1;   // Brevo double opt-in template
const REDIRECT_URL = "https://sidestreet.club/danke.html";

const json = (status, body) => ({
  statusCode: status,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { ok: false });

  let data;
  try { data = JSON.parse(event.body || "{}"); } catch { return json(400, { ok: false }); }

  // Honeypot: bots fill this hidden field. Pretend success, do nothing.
  if (data.company) return json(200, { ok: true });

  const email = String(data.email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) {
    return json(400, { ok: false, error: "invalid_email" });
  }
  if (data.consent !== true) return json(400, { ok: false, error: "no_consent" });

  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) {
    console.error("BREVO_API_KEY is not set");
    return json(500, { ok: false });
  }

  try {
    const res = await fetch("https://api.brevo.com/v3/contacts/doubleOptinConfirmation", {
      method: "POST",
      headers: { "api-key": apiKey, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        email,
        includeListIds: [LIST_ID],
        templateId: TEMPLATE_ID,
        redirectionUrl: REDIRECT_URL,
      }),
    });
    if (res.ok) return json(200, { ok: true });

    const text = await res.text();
    console.error("Brevo error", res.status, text);
    // Already on the list: don't reveal that, just report success.
    if (res.status === 400 && /exist|duplicate/i.test(text)) return json(200, { ok: true });
    return json(502, { ok: false });
  } catch (err) {
    console.error("Request failed", err);
    return json(502, { ok: false });
  }
};
