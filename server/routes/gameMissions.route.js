const router = require('express').Router();
const verify = require('../middleware/verifyAdmin.middleware');
const authorize = require('../middleware/authorize.middleware');

const wikiOrigins = new Map([
  ['red-dead-redemption-2', 'https://reddead.fandom.com'],
  ['ghost-of-tsushima', 'https://ghostfranchise.fandom.com'],
]);

const guideOrigin = 'https://www.powerpyx.com';
const admins = [verify, authorize('superAdmin', 'admin')];

router.get('/image', async (req, res) => {
  const { url } = req.query;
  const match = typeof url === 'string' && url.length <= 1000 &&
    url.match(/^https:\/\/static\.wikia\.nocookie\.net\/(ghostoftsushima|reddead)\/images\//);
  if (!match) return res.sendStatus(400);
  const upstream = new URL(url);
  if (!upstream.pathname.startsWith('/' + match[1] + '/images/')) return res.sendStatus(400);
  const referer = match[1] === 'reddead' ? wikiOrigins.get('red-dead-redemption-2') : wikiOrigins.get('ghost-of-tsushima');
  try {
    const response = await fetch(upstream, {
      headers: { referer: referer + '/' }, redirect: 'error', signal: AbortSignal.timeout(10000),
    });
    const type = response.headers.get('content-type');
    if (!response.ok || !response.body || !/^image\/(?:webp|png|jpeg|gif|avif)$/i.test(type || '')) {
      await response.body?.cancel();
      return res.sendStatus(502);
    }
    let size = 0;
    const chunks = [];
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > 5 * 1024 * 1024) return res.sendStatus(502);
      chunks.push(chunk);
    }
    res.set({ 'Content-Type': type, 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' });
    return res.send(Buffer.concat(chunks));
  } catch {
    return res.sendStatus(502);
  }
});

router.get('/guide', ...admins, async (req, res, next) => {
  const { title, slug } = req.query;
  const url = new URL(guideOrigin);
  if (typeof slug === 'string' && /^[a-z0-9][a-z0-9-]{0,199}$/.test(slug)) {
    url.pathname = '/' + slug + '/';
  } else if (slug === undefined && typeof title === 'string' && title.trim() && title.length <= 160) {
    url.searchParams.set('s', title.trim() + ' walkthrough');
  } else {
    return res.sendStatus(400);
  }
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(12000), redirect: 'error' });
    if (response.status === 404) return res.sendStatus(404);
    if (!response.ok) throw new Error('Mission guide unavailable');
    res.json({ data: await response.text() });
  } catch (error) {
    error.status = 502;
    next(error);
  }
});

router.get('/', ...admins, async (req, res, next) => {
  const page = req.query.page;
  const origin = wikiOrigins.get(req.query.game ?? 'red-dead-redemption-2');
  if (!origin || typeof page !== 'string' || !page.trim() || page.length > 200) return res.sendStatus(400);
  const url = new URL('/api.php', origin);
  url.search = new URLSearchParams({ action: 'parse', page, redirects: '1', prop: 'text', format: 'json', formatversion: '2' });
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(12000), redirect: 'error' });
    if (!response.ok) throw new Error('Mission wiki unavailable');
    const { parse } = await response.json();
    if (typeof parse?.text !== 'string') return res.sendStatus(404);
    res.json({ data: parse.text });
  } catch (error) {
    error.status = 502;
    next(error);
  }
});
module.exports = router;
