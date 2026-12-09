const router = require('express').Router();
const verify = require('../middleware/verifyAdmin.middleware');
const authorize = require('../middleware/authorize.middleware');

const wikiOrigins = new Map([
  ['red-dead-redemption-2', 'https://reddead.fandom.com'],
  ['ghost-of-tsushima', 'https://ghostfranchise.fandom.com'],
  ['the-witcher-3', 'https://witcher.fandom.com'],
]);
const wikiImageGames = new Map([
  ['reddead', 'red-dead-redemption-2'],
  ['ghostoftsushima', 'ghost-of-tsushima'],
  ['witcher', 'the-witcher-3'],
]);

const guideOrigin = 'https://www.powerpyx.com';
const admins = [verify, authorize('superAdmin', 'admin')];

router.get('/search', ...admins, async (req, res, next) => {
  const { title } = req.query;
  if (typeof title !== 'string' || !title.trim() || title.length > 160) return res.sendStatus(400);
  const url = new URL('https://www.bing.com/search');
  url.search = new URLSearchParams({
    q: `"${title.replaceAll('"', '').trim()}" (walkthrough OR "main quests" OR "story missions")`,
    format: 'rss',
  });
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(10000), redirect: 'error' });
    if (!response.ok) throw new Error('Mission web search unavailable');
    const data = await response.text();
    if (!/<rss[\s>]/i.test(data)) throw new Error('Invalid mission web search response');
    res.json({ data });
  } catch (error) {
    error.status = 502;
    next(error);
  }
});

async function redDeadGalleryImage(page) {
  const slug = page.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!slug) return null;
  const url = `https://outlawdb.com/i/1920/img/rdr2/mission/${slug}/1.webp`;
  try {
    const response = await fetch(url, {
      headers: { range: 'bytes=0-63' }, redirect: 'error', signal: AbortSignal.timeout(6000),
    });
    await response.body?.cancel();
    return response.ok && /^image\/webp\b/i.test(response.headers.get('content-type') || '') ? url : null;
  } catch {
    return null;
  }
}

router.post('/wiki-images', ...admins, async (req, res, next) => {
  const { game, pages } = req.body || {};
  const origin = wikiOrigins.get(game);
  if (!origin || !Array.isArray(pages) || !pages.length || pages.length > 50 ||
      pages.some(page => typeof page !== 'string' || !page.trim() || page.length > 200 || page.includes('|'))) {
    return res.sendStatus(400);
  }
  const url = new URL('/api.php', origin);
  url.search = new URLSearchParams({
    action: 'query', prop: 'pageimages', piprop: 'thumbnail', pithumbsize: '640', pilicense: 'any',
    titles: pages.join('|'), redirects: '1', format: 'json', formatversion: '2',
  });
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(12000), redirect: 'error' });
    if (!response.ok) throw new Error('Mission wiki unavailable');
    const { query } = await response.json();
    if (!Array.isArray(query?.pages)) throw new Error('Invalid mission wiki image response');
    const aliases = new Map([...(query.normalized || []), ...(query.redirects || [])].map(({ from, to }) => [from, to]));
    const imagePath = '/' + [...wikiImageGames].find(([, source]) => source === game)[0] + '/images/';
    const images = new Map(query.pages.map(page => [page.title, page.thumbnail?.source]));
    const data = new Map(pages.flatMap(page => {
      const normalized = aliases.get(page) || page;
      const source = images.get(aliases.get(normalized) || normalized);
      if (!source || !URL.canParse(source)) return [];
      const image = new URL(source);
      return image.origin === 'https://static.wikia.nocookie.net' && image.pathname.startsWith(imagePath)
        ? [[page, image.href]] : [];
    }));
    if (game === 'red-dead-redemption-2') {
      const missing = [...new Set(pages)].filter(page => !data.has(page));
      for (let index = 0; index < missing.length; index += 5) {
        await Promise.all(missing.slice(index, index + 5).map(async page => {
          const image = await redDeadGalleryImage(page);
          if (image) data.set(page, image);
        }));
      }
    }
    res.json({ data: Object.fromEntries(data) });
  } catch (error) {
    error.status = 502;
    next(error);
  }
});

router.get('/image', async (req, res) => {
  const { url } = req.query;
  const match = typeof url === 'string' && url.length <= 1000 &&
    url.match(/^https:\/\/static\.wikia\.nocookie\.net\/([a-z]+)\/images\//);
  if (!match) return res.sendStatus(400);
  const upstream = new URL(url);
  if (!upstream.pathname.startsWith('/' + match[1] + '/images/')) return res.sendStatus(400);
  const referer = wikiOrigins.get(wikiImageGames.get(match[1]));
  if (!referer) return res.sendStatus(400);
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
