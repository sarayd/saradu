// POST {path, b64}: store one media file as a git blob, return its sha. Sent one at a time to stay under Vercel's body limit.
const L = require('./_lib');
const PATH_RE = /^media\/things\/(thumbs\/)?[a-z0-9][a-z0-9-]{0,80}\.(jpe?g|png|webp|gif|avif|mp4|mov|webm)$/;

module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') return L.send(res, 405, { error: 'method' });
    if (!L.guard(req, res)) return;
    const { path, b64 } = await L.body(req);
    if (!PATH_RE.test(path || '') || typeof b64 !== 'string' || !b64) return L.send(res, 400, { error: 'bad_file' });
    const blob = await L.gh('/git/blobs', { method: 'POST', body: JSON.stringify({ content: b64, encoding: 'base64' }) });
    return L.send(res, 200, { path, sha: blob.sha });
  } catch (e) { return L.send(res, e.status || 500, { error: 'server', message: e.message }); }
};
