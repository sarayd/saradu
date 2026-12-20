// Shared helpers for the /edit backend. Files starting with _ are not routes on Vercel.
const crypto = require('crypto');

const REPO = process.env.GITHUB_REPO || 'sarayd/saradu';
const env = k => process.env[k] || '';
const configured = () => !!(env('GITHUB_TOKEN') && env('GOOGLE_CLIENT_ID') && env('ALLOWED_EMAIL') && env('SESSION_SECRET'));
const allowed = () => env('ALLOWED_EMAIL').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);

const b64u = b => Buffer.from(b).toString('base64url');
const sign = s => crypto.createHmac('sha256', env('SESSION_SECRET')).update(s).digest('base64url');
const DAYS = 30;

function makeSession(email) {
  const body = b64u(JSON.stringify({ e: email, x: Date.now() + DAYS * 864e5 }));
  return body + '.' + sign(body);
}
function readSession(req) {
  const m = (req.headers.cookie || '').match(/(?:^|;\s*)edit_sess=([^;]+)/);
  if (!m || !env('SESSION_SECRET')) return null;
  const [body, sig] = m[1].split('.');
  if (!body || !sig) return null;
  const good = sign(body);
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (p.x < Date.now() || !allowed().includes(String(p.e).toLowerCase())) return null;
    return p.e;
  } catch (e) { return null; }
}
const cookie = (v, maxAge) => 'edit_sess=' + v + '; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=' + maxAge;

function send(res, status, obj, headers = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  for (const k in headers) res.setHeader(k, headers[k]);
  res.end(JSON.stringify(obj));
}

async function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
  const chunks = []; for await (const c of req) chunks.push(c);
  return JSON.parse(Buffer.concat(chunks).toString() || '{}');
}

// Every write must come from our own page (blocks cross-site form posts).
function guard(req, res) {
  if (!configured()) { send(res, 503, { error: 'not_configured' }); return null; }
  const who = readSession(req);
  if (!who) { send(res, 401, { error: 'signed_out' }); return null; }
  if (req.method !== 'GET' && req.headers['x-edit'] !== '1') { send(res, 403, { error: 'bad_request' }); return null; }
  return who;
}

async function gh(path, opts = {}) {
  const r = await fetch('https://api.github.com/repos/' + REPO + path, {
    ...opts,
    headers: { Authorization: 'Bearer ' + env('GITHUB_TOKEN'), Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'saradu-edit', ...(opts.body ? { 'Content-Type': 'application/json' } : {}) }
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error('GitHub ' + r.status + ': ' + (j.message || '')); e.status = r.status; throw e; }
  return j;
}

const BRANCH_RE = /^[A-Za-z0-9._\/-]{1,100}$/;
const branchOf = q => { const b = (q && q.branch) || env('GITHUB_BRANCH') || 'main'; if (!BRANCH_RE.test(b) || b.includes('..')) throw Object.assign(new Error('bad branch'), { status: 400 }); return b; };

module.exports = { REPO, env, configured, allowed, makeSession, readSession, cookie, send, body, guard, gh, branchOf, DAYS };
