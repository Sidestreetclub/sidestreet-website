// Contact form -> Brevo transactional email to the team inbox.
const TO_EMAIL = "team@sidestreet.club";
const SENDER = { name: "Sidestreet.club Website", email: "team@sidestreet.club" };

const json = (statusCode, body) => ({
  statusCode,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "method_not_allowed" });

  let data;
  try { data = JSON.parse(event.body || "{}"); } catch { return json(400, { error: "bad_json" }); }

  // Honeypot: bots fill this, humans never see it. Pretend success.
  if (data.company) return json(200, { ok: true });

  const name = String(data.name || "").trim();
  const email = String(data.email || "").trim();
  const message = String(data.message || "").trim();

  if (!name || name.length > 100) return json(400, { error: "invalid_name" });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return json(400, { error: "invalid_email" });
  if (message.length < 5 || message.length > 3000) return json(400, { error: "invalid_message" });
  if (data.consent !== true) return json(400, { error: "no_consent" });

  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) { console.error("BREVO_API_KEY is not set"); return json(500, { error: "server_config" }); }

  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": apiKey, "Content-Type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: SENDER,
      to: [{ email: TO_EMAIL }],
      replyTo: { email, name },
      subject: `Website message from ${name.replace(/[\r\n]+/g, " ")}`,
      htmlContent: `<p><strong>From:</strong> ${esc(name)} &lt;${esc(email)}&gt;</p><p style="white-space:pre-wrap">${esc(message)}</p>`,
      textContent: `From: ${name} <${email}>\n\n${message}`,
    }),
  });

  if (!res.ok) {
    console.error("Brevo error", res.status, await res.text());
    return json(502, { error: "send_failed" });
  }
  return json(200, { ok: true });
};
