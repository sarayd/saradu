// Turns posts.json into blog pages. Used by api/blog.js to serve them and by /edit for the live preview.
(function (g) {
  const SITE = 'https://saradu.com';
  const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const slugify = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f'’]/g, '').replace(/[^a-z0-9]+/g, '-').slice(0, 80).replace(/^-+|-+$/g, '');

  // ---------- text ----------
  // A small Markdown subset: *italic*, **bold**, [text](url), ## heading, > quote, - list. A blank line starts a new block.
  function inline(s) {
    const emph = t => esc(t).replace(/\*\*([^\s*](?:[^*]*[^\s*])?)\*\*/g, '<strong>$1</strong>').replace(/\*([^\s*](?:[^*]*[^\s*])?)\*/g, '<em>$1</em>');
    const link = /\[([^\]\n]+)\]\(((?:https?:\/\/|mailto:|\/)[^\s)]*)\)/g;
    let out = '', at = 0, m;
    while ((m = link.exec(s))) {
      out += emph(s.slice(at, m.index)) + '<a href="' + esc(m[2]) + '">' + emph(m[1]) + '</a>';
      at = m.index + m[0].length;
    }
    return out + emph(s.slice(at));
  }
  const lines = s => s.split('\n').map(inline).join('<br>');
  function markdown(text) {
    return String(text || '').replace(/\r\n?/g, '\n').split(/\n[ \t]*\n/).map(b => b.trim()).filter(Boolean).map(b => {
      if (/^## .+$/.test(b)) return '<h2>' + inline(b.slice(3)) + '</h2>';
      const ls = b.split('\n');
      if (ls.every(l => /^> ?/.test(l))) return '<blockquote>' + lines(ls.map(l => l.replace(/^> ?/, '')).join('\n')) + '</blockquote>';
      if (ls.every(l => /^- /.test(l))) return '<ul>' + ls.map(l => '<li>' + inline(l.slice(2)) + '</li>').join('') + '</ul>';
      return '<p>' + lines(b) + '</p>';
    }).join('\n');
  }
  function describe(p) {
    if (p.description) return p.description;
    const t = String(p.body || '').replace(/\[([^\]\n]+)\]\([^)\s]*\)/g, '$1').replace(/^(## |> ?|- )/gm, '').replace(/\*/g, '').replace(/\s+/g, ' ').trim();
    return t.length > 160 ? t.slice(0, 159).replace(/\s+\S*$/, '') + '…' : t;
  }

  // ---------- data ----------
  // Returns a message for the first problem that would break a page, or '' when everything is fine.
  function check(posts) {
    if (!Array.isArray(posts)) return 'The posts could not be read.';
    const seen = new Set();
    for (const p of posts) {
      if (!p || typeof p !== 'object') return 'The posts could not be read.';
      const name = '“' + (p.title || p.slug || 'Untitled') + '”';
      if (['title', 'slug', 'date', 'body'].some(k => typeof p[k] !== 'string') || (p.description !== undefined && typeof p.description !== 'string')) return name + ' is missing something.';
      if (!p.title.trim()) return 'Every post needs a title.';
      if (p.slug.length > 80 || !SLUG_RE.test(p.slug)) return name + ' needs a link made of lowercase letters, numbers and dashes.';
      if (seen.has(p.slug)) return 'Two posts share the link “' + p.slug + '”.';
      if (!DATE_RE.test(p.date) || isNaN(new Date(p.date + 'T12:00:00Z'))) return name + ' needs a date.';
      seen.add(p.slug);
    }
    return '';
  }
  const serialize = posts => JSON.stringify(posts.map(p => {
    const o = { slug: p.slug, title: p.title, date: p.date };
    if (p.draft) o.draft = true;
    if (p.description) o.description = p.description;
    o.body = p.body;
    return o;
  }), null, 2) + '\n';
  const published = posts => posts.filter(p => !p.draft).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  // ---------- pages ----------
  const day = (d, month) => { const t = new Date(d + 'T12:00:00Z'); return isNaN(t) ? '' : t.toLocaleDateString('en-US', { month, day: 'numeric', year: 'numeric', timeZone: 'UTC' }); };
  const time = (d, month) => '<time datetime="' + esc(d) + '">' + day(d, month) + '</time>';
  const crumbs = items => ({ '@type': 'BreadcrumbList', itemListElement: items.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) });

  function page({ title, desc, url, type, published, graph, main, onList }) {
    const nav = '<a href="/investing">Investing</a><a href="/blog"' + (onList ? ' aria-current="page"' : '') + '>Blog</a><a href="/#mx">Random</a>';
    const ld = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <!-- Google tag (gtag.js) -->
    <script async src="https://www.googletagmanager.com/gtag/js?id=G-SXFF4480YR"></script>
    <script>
      window.dataLayer = window.dataLayer || [];
      function gtag(){dataLayer.push(arguments);}
      gtag('js', new Date());
      gtag('config', 'G-SXFF4480YR');
    </script>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <link rel="icon" href="/favicon.ico" sizes="48x48">
    <link rel="icon" href="/icon.svg" type="image/svg+xml">
    <link rel="icon" href="/icon-192.png" type="image/png" sizes="192x192">
    <link rel="apple-touch-icon" href="/apple-touch-icon.png">
    <title>${esc(title)} — Sara Du</title>
    <meta name="description" content="${esc(desc)}">
    <link rel="canonical" href="${esc(url)}">
    <meta property="og:type" content="${type}">
    <meta property="og:site_name" content="Sara Du">
    <meta property="og:title" content="${esc(title)}">
    <meta property="og:description" content="${esc(desc)}">
    <meta property="og:url" content="${esc(url)}">${published ? `
    <meta property="article:published_time" content="${esc(published)}">` : ''}
    <meta property="og:image" content="${SITE}/og.png">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:image" content="${SITE}/og.png">
    <meta name="twitter:site" content="@saradu">
    <script type="application/ld+json">${ld}</script>
    <link rel="preload" href="/fonts/ABCMarist-Book.woff" as="font" type="font/woff" crossorigin>
    <link rel="stylesheet" href="/blog.css">
</head>
<body>
<nav class="mtop"><a class="nm" href="/">Sara Du</a><span>${nav}</span></nav>
<aside class="rail"><nav><a class="nm" href="/">Sara Du</a>${nav}</nav><nav><a href="https://x.com/saradu">X</a><a href="https://www.linkedin.com/in/saradu">LinkedIn</a><a href="https://saradu.substack.com">Substack</a></nav></aside>
<main class="page">${main}</main>
</body>
</html>
`;
  }

  const postMain = p => `<article class="post">
<h1>${esc(p.title)}</h1>
${time(p.date, 'long')}
${markdown(p.body)}
</article>
<a class="back" href="/blog">&larr; Blog</a>`;

  function postPage(p) {
    const url = SITE + '/blog/' + p.slug, desc = describe(p);
    return page({
      title: p.title, desc, url, type: 'article', published: p.date, main: postMain(p),
      graph: [
        { '@type': 'BlogPosting', '@id': url + '#post', url, headline: p.title, description: desc, datePublished: p.date, author: { '@type': 'Person', '@id': SITE + '/#person', name: 'Sara Du', url: SITE + '/' }, isPartOf: { '@id': SITE + '/blog#blog' }, image: SITE + '/og.png' },
        crumbs([['Sara Du', SITE + '/'], ['Blog', SITE + '/blog'], [p.title, url]])
      ]
    });
  }

  function listPage(posts) {
    const url = SITE + '/blog', desc = 'Writing by Sara Du, founder of Ando.', list = published(posts);
    return page({
      title: 'Blog', desc, url, type: 'website', onList: true,
      main: '<h1>Blog</h1>\n' + (list.length
        ? '<ul class="posts">\n' + list.map(p => `<li><a href="/blog/${esc(p.slug)}"><span>${esc(p.title)}</span>${time(p.date, 'short')}</a></li>`).join('\n') + '\n</ul>'
        : '<p class="soon">Coming soon.</p>'),
      graph: [
        { '@type': 'Blog', '@id': url + '#blog', url, name: 'Sara Du’s blog', description: desc, author: { '@id': SITE + '/#person' }, isPartOf: { '@id': SITE + '/#website' } },
        crumbs([['Sara Du', SITE + '/'], ['Blog', url]])
      ]
    });
  }

  g.BlogIO = { check, serialize, published, slugify, markdown, describe, postMain, postPage, listPage };
  if (typeof module !== 'undefined' && module.exports) module.exports = g.BlogIO;
})(typeof window !== 'undefined' ? window : globalThis);
