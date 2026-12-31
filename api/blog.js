// Serves /blog and /blog/:slug from posts.json. Drafts and unknown posts get the 404 page.
const fs = require('fs');
const path = require('path');
const B = require('../admin/blog-io.js');
const posts = require('../posts.json');

module.exports = (req, res) => {
  const slug = String((req.query || {}).slug || '');
  const post = slug && B.published(posts).find(p => p.slug === slug);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (slug && !post) {
    res.statusCode = 404;
    let html = 'Not found';
    try { html = fs.readFileSync(path.join(__dirname, '..', '404.html'), 'utf8'); } catch (e) {}
    return res.end(html);
  }
  // Vercel clears its cache on every deploy, so a saved edit shows as soon as it is live.
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=86400');
  res.end(post ? B.postPage(post) : B.listPage(posts));
};
