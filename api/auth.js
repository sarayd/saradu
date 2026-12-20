// GET: who am I (or the Google client id to sign in). POST {credential}: Google sign-in. DELETE: sign out.
const L = require('./_lib');

module.exports = async (req, res) => {
  try {
    if (!L.configured()) return L.send(res, 503, { error: 'not_configured' });
    if (req.method === 'GET') {
      const who = L.readSession(req);
      return who ? L.send(res, 200, { email: who, branch: L.env('GITHUB_BRANCH') || 'main' }) : L.send(res, 401, { error: 'signed_out', googleClientId: L.env('GOOGLE_CLIENT_ID') });
    }
    if (req.method === 'DELETE') return L.send(res, 200, { ok: true }, { 'Set-Cookie': L.cookie('', 0) });
    if (req.method !== 'POST') return L.send(res, 405, { error: 'method' });
    if (req.headers['x-edit'] !== '1') return L.send(res, 403, { error: 'bad_request' });
    const { credential } = await L.body(req);
    if (!credential || typeof credential !== 'string') return L.send(res, 400, { error: 'missing_credential' });
    // Google checks the token's signature and expiry for us.
    const r = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(credential));
    const t = await r.json().catch(() => ({}));
    const email = String(t.email || '').toLowerCase();
    const ok = r.ok && t.aud === L.env('GOOGLE_CLIENT_ID') && (t.email_verified === true || t.email_verified === 'true') &&
      ['accounts.google.com', 'https://accounts.google.com'].includes(t.iss) && Number(t.exp) * 1000 > Date.now() && L.allowed().includes(email);
    if (!ok) return L.send(res, 403, { error: 'not_allowed' });
    return L.send(res, 200, { email, branch: L.env('GITHUB_BRANCH') || 'main' }, { 'Set-Cookie': L.cookie(L.makeSession(email), L.DAYS * 86400) });
  } catch (e) { return L.send(res, 500, { error: 'server', message: e.message }); }
};
