/**
 * Moody Movie beta list signup: a Cloudflare Worker.
 *
 * The website posts { email } here. This function adds the email to your Resend contacts
 * with the Resend API key kept secret on Cloudflare, never in the website's code.
 *
 * Settings (Cloudflare dashboard: your Worker, Settings, Variables and Secrets):
 *   RESEND_API_KEY   secret, from resend.com (API Keys). Required.
 *   ALLOWED_ORIGIN   the website address allowed to post here,
 *                    for example https://enikotsz-ops.github.io (no trailing slash). Required.
 *
 * Resend endpoint used: POST https://api.resend.com/contacts (Create Contact).
 * Docs: https://resend.com/docs/api-reference/contacts/create-contact
 */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function cors(origin, allowed) {
  return {
    'Access-Control-Allow-Origin': origin === allowed ? allowed : 'null',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

function reply(status, body, headers) {
  return new Response(JSON.stringify(body), {
    status,
    headers: Object.assign({ 'Content-Type': 'application/json' }, headers),
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGIN || '').replace(/\/$/, '');
    const h = cors(origin, allowed);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    if (request.method !== 'POST') return reply(405, { ok: false, error: 'POST only' }, h);
    if (!allowed || origin !== allowed) return reply(403, { ok: false, error: 'origin not allowed' }, h);
    if (!env.RESEND_API_KEY) return reply(500, { ok: false, error: 'not configured' }, h);

    let data;
    try {
      data = await request.json();
    } catch (e) {
      return reply(400, { ok: false, error: 'bad request' }, h);
    }
    // Hidden "website" field: people never see it, so anything in it came from a bot.
    if (data && data.website) return reply(200, { ok: true }, h);

    const email = String((data && data.email) || '').trim().toLowerCase();
    if (email.length > 254 || !EMAIL.test(email)) return reply(400, { ok: false, error: 'invalid email' }, h);

    const res = await fetch('https://api.resend.com/contacts', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email, unsubscribed: false }),
    });
    if (res.ok) return reply(200, { ok: true }, h);

    // Someone signing up twice is fine: tell them they're in.
    const text = await res.text();
    if (/already exists/i.test(text)) return reply(200, { ok: true }, h);
    console.log('Resend error', res.status, text.slice(0, 300));
    return reply(502, { ok: false, error: 'could not save' }, h);
  },
};
