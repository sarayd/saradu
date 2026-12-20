// Serves the homepage for /things/:channel/:block with link-preview tags for that block,
// so a shared link previews its own content. The page then opens the block client-side.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Must match slug/slugW/keys in index.html.
const slug = x => String(x || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const slugW = x => { const t = slug(x); if (t.length <= 40) return t; const c = t.slice(0, 41); return c.slice(0, c.lastIndexOf('-')) || t.slice(0, 40); };
function keys(c, byAlt) {
  const seen = {};
  return c.blocks.map((b, i) => {
    let k = slugW(b.type === 'text' && String(b.content).length > 60 ? '' : (b.type === 'text' ? b.content : (byAlt ? b.alt : (b.subtitle || b.caption || b.alt)))) || String(i + 1);
    if (seen[k]) { seen[k]++; k += '-' + seen[k]; } else seen[k] = 1;
    return k;
  });
}
const clip = (s, n) => { s = String(s || '').split(/\n+/).map(l => l.trim().replace(/^[·•\-]\s*/, '')).filter(Boolean).join(', ').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };
const thumb = src => 'media/things/thumbs/' + src.split('/').pop().replace(/\.[^.]+$/, '') + '.webp';

module.exports = async (req, res) => {
  // Static files may not be bundled with the function, so fall back to fetching them from this site.
  const origin = 'https://' + (req.headers['x-forwarded-host'] || req.headers.host || 'saradu.com');
  const get = async f => { try { return read(f); } catch (e) { const r = await fetch(origin + '/' + f); if (!r.ok) throw new Error(f + ' ' + r.status); return r.text(); } };
  let html;
  try { html = await get('index.html'); } catch (e) { res.statusCode = 302; res.setHeader('Location', '/'); return res.end(); }
  const q = req.query || {};
  const cs = String(q.c || ''), bk = String(q.b || '');
  try {
    const t = await get('things.js');
    const pre = t.split('// =============================================================\n// Helpers')[0];
    const [CH, SUB] = new Function(pre + ';return [CHANNELS,typeof SUBCHANNELS!=="undefined"?SUBCHANNELS:[]]')();
    const c = [...CH, ...SUB].find(x => x.slug === cs && !x.hidden && x.blocks && x.blocks.length);
    if (c) {
      let title = c.title + ' · Sara Du', desc = c.intro || (c.blocks.length + ' things in ' + c.title + ', collected by Sara Du.'), img = '/og.png';
      const ks = keys(c);
      let i = ks.indexOf(bk); if (i < 0) i = keys(c, true).indexOf(bk); if (i < 0 && /^\d+$/.test(bk)) i = +bk - 1;
      const b = i >= 0 ? c.blocks[i] : null;
      const url = 'https://saradu.com/things/' + c.slug + (b ? '/' + ks[i] : bk ? '/' + bk : '');
      if (b) {
        const name = b.type === 'text' ? (String(b.content).length > 60 ? '' : b.content) : (b.subtitle || b.caption || b.alt);
        title = (name ? name + ' · ' : '') + c.title + ' · Sara Du';
        desc = b.type === 'text' ? (b.description || (name ? '' : b.content)) : (b.description || '');
        desc = desc || 'From ' + c.title + ', collected by Sara Du.';
        if (b.type === 'image' && b.src) img = '/' + b.src;
        else if (b.type === 'video' && b.src) img = '/' + thumb(b.src);
      }
      desc = clip(desc, 200);
      const abs = /^https?:/.test(img) ? img : 'https://saradu.com' + img;
      const set = (re, rep) => { html = html.replace(re, rep); };
      set(/<title>[^<]*<\/title>/, '<title>' + esc(title) + '</title>');
      set(/<meta name="description" content="[^"]*">/, '<meta name="description" content="' + esc(desc) + '">');
      set(/<link rel="canonical" href="[^"]*">/, '<link rel="canonical" href="' + esc(url) + '">');
      set(/<meta property="og:type" content="[^"]*">/, '<meta property="og:type" content="article">');
      set(/<meta property="og:title" content="[^"]*">/, '<meta property="og:title" content="' + esc(title) + '">');
      set(/<meta property="og:description" content="[^"]*">/, '<meta property="og:description" content="' + esc(desc) + '">');
      set(/<meta property="og:url" content="[^"]*">/, '<meta property="og:url" content="' + esc(url) + '">');
      set(/<meta property="og:image" content="[^"]*">/, '<meta property="og:image" content="' + esc(abs) + '">');
      set(/<meta name="twitter:image" content="[^"]*">/, '<meta name="twitter:image" content="' + esc(abs) + '">');
    }
  } catch (e) { /* fall through with the plain homepage */ }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400');
  res.end(html);
};
