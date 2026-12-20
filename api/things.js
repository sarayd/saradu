// GET ?branch=: current things.js. POST {branch, sha, text, files:[{path, sha}], message}: commit it (plus uploaded media) in one go.
const L = require('./_lib');
const PATH = 'things.js';
const START = 'const CHANNELS = [';
const END = '\n// =============================================================\n// Helpers';
const MEDIA_RE = /^media\/things\/(thumbs\/)?[a-z0-9][a-z0-9-]{0,80}\.(jpe?g|png|webp|gif|avif|mp4|mov|webm)$/;
const split = t => { const a = t.indexOf(START), b = t.indexOf(END); if (a < 0 || b < a) return null; return { head: t.slice(0, a), tail: t.slice(b) }; };

module.exports = async (req, res) => {
  try {
    if (!L.guard(req, res)) return;
    const branch = L.branchOf(req.method === 'GET' ? req.query : null);
    if (req.method === 'GET') {
      const f = await L.gh('/contents/' + PATH + '?ref=' + encodeURIComponent(branch));
      return L.send(res, 200, { sha: f.sha, text: Buffer.from(f.content, 'base64').toString('utf8'), branch });
    }
    if (req.method !== 'POST') return L.send(res, 405, { error: 'method' });
    const b = await L.body(req);
    const br = L.branchOf({ branch: b.branch });
    if (typeof b.text !== 'string' || b.text.length > 2e6) return L.send(res, 400, { error: 'bad_text' });
    const files = Array.isArray(b.files) ? b.files : [];
    if (files.length > 60 || files.some(f => !MEDIA_RE.test(f.path || '') || !/^[0-9a-f]{40}$/.test(f.sha || ''))) return L.send(res, 400, { error: 'bad_files' });

    const ref = await L.gh('/git/ref/heads/' + encodeURIComponent(br));
    const head = ref.object.sha;
    const cur = await L.gh('/contents/' + PATH + '?ref=' + head);
    if (cur.sha !== b.sha) return L.send(res, 409, { error: 'conflict', message: 'things.js changed since you loaded it. Copy anything you need, then Reload.' });
    // Only the data block may change: the code around it must match what is on GitHub.
    const was = split(Buffer.from(cur.content, 'base64').toString('utf8')), now = split(b.text);
    if (!was || !now || was.head !== now.head || was.tail !== now.tail) return L.send(res, 400, { error: 'outside_data', message: 'Only the channel data can be edited here.' });

    const commit = await L.gh('/git/commits/' + head);
    const tb = await L.gh('/git/blobs', { method: 'POST', body: JSON.stringify({ content: Buffer.from(b.text, 'utf8').toString('base64'), encoding: 'base64' }) });
    const tree = files.map(f => ({ path: f.path, mode: '100644', type: 'blob', sha: f.sha })).concat([{ path: PATH, mode: '100644', type: 'blob', sha: tb.sha }]);
    const nt = await L.gh('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: commit.tree.sha, tree }) });
    const msg = String(b.message || 'Edit things (via /edit)').slice(0, 200);
    const nc = await L.gh('/git/commits', { method: 'POST', body: JSON.stringify({ message: msg, tree: nt.sha, parents: [head] }) });
    await L.gh('/git/refs/heads/' + encodeURIComponent(br), { method: 'PATCH', body: JSON.stringify({ sha: nc.sha }) });
    return L.send(res, 200, { sha: tb.sha, commit: nc.sha });
  } catch (e) { return L.send(res, e.status || 500, { error: 'server', message: e.message }); }
};
