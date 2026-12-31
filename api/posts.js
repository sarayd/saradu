// GET ?branch=: current posts.json. POST {branch, sha, posts, message}: check and commit it.
const L = require('./_lib');
const B = require('../admin/blog-io.js');
const PATH = '/contents/posts.json';

module.exports = async (req, res) => {
  try {
    if (!L.guard(req, res)) return;
    if (req.method === 'GET') {
      const branch = L.branchOf(req.query);
      try {
        const f = await L.gh(PATH + '?ref=' + encodeURIComponent(branch));
        return L.send(res, 200, { sha: f.sha, posts: JSON.parse(Buffer.from(f.content, 'base64').toString('utf8')) });
      } catch (e) {
        if (e.status === 404) return L.send(res, 200, { sha: null, posts: [] });
        throw e;
      }
    }
    if (req.method !== 'POST') return L.send(res, 405, { error: 'method' });
    const b = await L.body(req);
    const branch = L.branchOf({ branch: b.branch });
    const bad = B.check(b.posts);
    if (bad) return L.send(res, 400, { error: 'bad_posts', message: bad });
    if (b.sha !== null && !/^[0-9a-f]{40}$/.test(b.sha || '')) return L.send(res, 400, { error: 'bad_sha' });
    try {
      // GitHub refuses the write if the file is no longer the version named by sha.
      const r = await L.gh(PATH, { method: 'PUT', body: JSON.stringify({ branch, ...(b.sha ? { sha: b.sha } : {}), message: String(b.message || 'Edit blog (via /edit)').slice(0, 200), content: Buffer.from(B.serialize(b.posts), 'utf8').toString('base64') }) });
      return L.send(res, 200, { sha: r.content.sha, commit: r.commit.sha });
    } catch (e) {
      if (e.status === 409 || e.status === 422) return L.send(res, 409, { error: 'conflict', message: 'The blog changed since you loaded it. Copy anything you need, then Reload.' });
      throw e;
    }
  } catch (e) { return L.send(res, e.status || 500, { error: 'server', message: e.message }); }
};
