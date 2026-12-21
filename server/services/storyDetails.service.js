const { load } = require('cheerio');
const { translatePersian } = require('./translation.service');
const { imageSource } = require('./gameMissionImages.service');
const { fandomImage } = require('../utils/gameCharacterImageSources');
const { suggestions } = require('./gameProtagonists.service');
const { communityFor } = require('./storyWiki.service');
const generator = require('./storyGenerator.service');

const communities = new Map([
  ['red-dead-redemption-2', 'reddead'], ['ghost-of-tsushima', 'ghostfranchise'],
  ['the-witcher-3', 'witcher'], ['gta-5', 'gta'], ['gta-6', 'gta'],
]);
const fa = text => /\p{Script=Arabic}/u.test(text || '');
const plain = value => value.replace(/\s+/g, ' ').trim();
const key = value => value.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim();
const picture = url => url && !/(?:logo|placeholder|icon|avatar|trophy|button|flag|banner)[-_.]|\/Wiki\.png\b/i.test(url);

function intro(text) {
  const sentences = plain(text).replace(/\[[\d,\s]+\]/g, '').split(/(?<!\b[A-Z]\.)(?<=[.!?])(?=\s)/);
  let result = '';
  for (const sentence of sentences.slice(0, 2)) {
    if (Buffer.byteLength(result + sentence) > 480) break;
    result += sentence;
  }
  return result.trim() || plain(text).slice(0, 120);
}

function wikiImage(community, src) {
  if (!picture(src) || !URL.canParse(src)) return false;
  const image = new URL(src);
  if (image.username || image.password) return false;
  if (community === 'gta') return image.origin === 'https://gta.wiki' && image.pathname.startsWith('/images/');
  const path = community === 'ghostfranchise' ? 'ghostoftsushima' : community;
  return Boolean(fandomImage(src) && image.pathname.startsWith('/' + path + '/images/'));
}

async function findWikiImage(community, name, request) {
  if (!community || !name || /[|#]/.test(name)) return;
  const origin = community === 'gta' ? 'https://gta.wiki' : 'https://' + community + '.fandom.com';
  const url = new URL('/api.php', origin);
  const variants = new Set([name, name.replace(/\b([A-Z]) (?=[A-Z][a-z])/g, '$1. '),
    name.replace(/^(?:chapter|mission|level)\s+\d+\s*[:–-]\s*/i, '')]);
  url.search = new URLSearchParams({ action: 'query', prop: 'pageimages', piprop: 'original',
    pilicense: 'any', redirects: '1', titles: [...variants].join('|'), format: 'json', formatversion: '2' });
  const res = await request(url, { signal: AbortSignal.timeout(7000), redirect: 'error' });
  if (!res.ok) return;
  const { query } = await res.json();
  return query?.pages?.map(page => page.original).find(image => image && image.width >= 120 &&
    image.height >= 90 && wikiImage(community, image.source))?.source;
}

async function wikiDetails(community, title, request, gameTitle = '') {
  if (!community || !title || /[|#]/.test(title)) return {};
  const origin = community === 'gta' ? 'https://gta.wiki' : 'https://' + community + '.fandom.com';
  const url = new URL('/api.php', origin);
  url.search = new URLSearchParams({ action: 'parse', page: title.replaceAll(' ', '_'), redirects: '1',
    prop: 'text', format: 'json', formatversion: '2' });
  const response = await request(url, { signal: AbortSignal.timeout(9000), redirect: 'error' });
  if (!response.ok) return {};
  const { parse } = await response.json();
  if (!parse?.text || /disambiguation/i.test(parse.title || '')) return {};
  const $ = load(parse.text);
  $('sup,script,style,.reference,.mw-editsection,.navbox').remove();
  const description = $('.mw-parser-output > p').toArray().map(el => plain($(el).text()))
    .find(text => text.length > 35 && !/may refer to|^this article|^for (?:the|other)/i.test(text));
  const images = $('.pi-image img,table.infobox img,.infobox-image img,.mw-parser-output .thumb img,figure.mw-default-size img,.mw-parser-output figure img,.mw-parser-output .gallerybox img')
    .toArray().map(el => ({
      src: ['data-src', 'data-original', 'data-lazy-src', 'src'].map(attr => $(el).attr(attr))
        .find(value => value && URL.canParse(value, origin) && wikiImage(community, new URL(value, origin).href)),
      lead: $(el).closest('.pi-image,table.infobox,.infobox-image').length > 0,
      caption: plain($(el).closest('figure,.thumb').find('figcaption,.thumbcaption').first().text() ||
        $(el).attr('alt') || '').slice(0, 70),
    })).filter(item => picture(item.src));
  images.sort((a, b) => Number(b.lead) - Number(a.lead));
  if (key(gameTitle) === 'dying light') images.sort((a, b) => Number(/The_Beast/i.test(a.src)) - Number(/The_Beast/i.test(b.src)));
  const choices = [];
  const captions = [];
  for (const { src, caption } of images) {
    const image = new URL(src, origin);
    if (choices.includes(image.href)) continue;
    choices.push(image.href);
    captions.push(caption);
    if (choices.length === 4) break;
  }
  return { description, imageUrl: choices[0], choices, captions, lead: images[0]?.lead };
}

async function mission(row, source, wikiGame, request, title) {
  const path = row.sourcePage;
  if (!path) return title ? wikiDetails(communityFor(title), row.title, request) : {};
  if (source === 'fandom') return wikiDetails(communityFor(title), path, request);
  if (source === 'mediawiki') return wikiDetails(communities.get(wikiGame), path, request);
  let url;
  if (source === 'powerpyx' && /^[a-z0-9-]{1,200}$/.test(path)) url = 'https://www.powerpyx.com/' + path + '/';
  if (source === 'gamepressure' && /^\/[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9]+$/i.test(path)) url = 'https://www.gamepressure.com' + path;
  if (!url) return {};
  const response = await request(url, { signal: AbortSignal.timeout(9000), redirect: 'error' });
  if (!response.ok) return {};
  const $ = load(await response.text());
  const root = $(source === 'powerpyx' ? '.entry-content' : '.p-word');
  const objectives = source === 'powerpyx' ? root.find('p,h2,h3,h4').filter((_, el) =>
    /^(?:main )?objectives?\s*:?$/i.test(plain($(el).text()))).first().next('ul,ol').children('li')
    .toArray().map(el => plain($(el).text())).filter(Boolean).slice(0, 30) : [];
  const description = root.find('p').toArray().map(el => plain($(el).text()))
    .find(text => text.length > 35 && !/walkthrough|this guide|^(?:difficulty|how to unlock|reward|starting location|recommended level|objectives|note):/i.test(text));
  const choices = root.find('img').toArray()
    .flatMap(el => [$(el).attr('data-src'), $(el).attr('src')])
    .concat($('meta[property="og:image"]').attr('content'))
    .filter(src => picture(src) && URL.canParse(src, url))
    .map(src => new URL(src, url).href).filter(src => imageSource(src)).slice(0, 4);
  return { description, imageUrl: choices[0], choices, objectives };
}

async function character(row, title, request) {
  const game = key(title);
  const community = /^(grand theft auto|gta) /.test(game) ? 'gta'
    : communityFor(title);
  const normalized = row.name.replace(/\b([A-Z]) (?=[A-Z][a-z])/g, '$1. ');
  let details = await wikiDetails(community, row.name, request, title).catch(() => ({}));
  if (!row.imageUrl && !details.imageUrl && normalized !== row.name) {
    const alternate = await wikiDetails(community, normalized, request, title).catch(() => null);
    if (alternate?.imageUrl) details = alternate;
  }
  if (!row.imageUrl && !details.imageUrl && !/^nba 2k/.test(game) &&
      (/^Q\d+$/.test(row.id) || row.name.split(' ').length > 1 || community)) {
    const options = await suggestions(/^Q\d+$/.test(row.id) ? row.id : 'manual-name', title, request, row.name).catch(() => []);
    details.choices = options.map(item => item.url).filter(picture).slice(0, 4);
    details.imageUrl = details.choices[0];
  }
  return details;
}

async function enrich(row, context, request = fetch, evidence = {}) {
  const isMission = context.section === 'missions';
  const field = isMission ? 'description' : 'description_fa';
  const details = await (isMission ? mission(row, context.provider, context.wikiGame, request, context.title)
    : character(row, context.title, request)).catch(() => ({}));
  const patch = {};
  if (!row.imageUrl && !details.imageUrl && context.title) {
    const community = communities.get(context.wikiGame) || communityFor(context.title);
    const name = isMission ? row.title : row.name;
    if (isMission && row.sourcePage && !['mediawiki', 'fandom'].includes(context.provider)) {
      const alternate = await wikiDetails(community, name, request, context.title).catch(() => null);
      if (alternate?.imageUrl) Object.assign(details, alternate, { description: details.description || alternate.description });
    }
    if (!details.imageUrl) details.imageUrl = await findWikiImage(community, name, request).catch(() => undefined);
  }
  evidence.source = details.description;
  if (!row.imageUrl) {
    evidence.images = [...new Set(details.choices || [])];
    evidence.captions = details.captions;
    evidence.lead = details.lead;
  }
  if (!row.imageUrl && details.imageUrl) patch.imageUrl = details.imageUrl;
  if (isMission && !row.description?.trim() && details.objectives?.length) {
    const text = details.objectives.map((goal, index) => (index + 1) + '. ' + goal).join('\n');
    const result = await translatePersian(text, request, {
      sourceLanguage: 'en', targetLanguage: 'fa', longText: true,
    }).catch(() => null);
    if (fa(result?.translation)) patch.description = 'اهداف مرحله\n' + result.translation;
    return patch;
  }
  if (!fa(row[field])) {
    const text = intro((isMission ? row.description || details.description : details.description || row.description) || '');
    if (fa(text)) patch[field] = text;
    else if (text) {
      const result = await translatePersian(text, request, { sourceLanguage: 'en', targetLanguage: 'fa' }).catch(() => null);
      if (fa(result?.translation)) {
        patch[field] = !isMission && !/\b(film|movie)\b/i.test(text)
          ? result.translation.replace(/شخصیت اصلی فیلم(?: های|‌های)?/g, 'شخصیت اصلی بازی')
          : result.translation;
      }
    }
  }
  return patch;
}

async function handler(req, res, next) {
  const { rows, title, section } = req.body || {};
  const field = section === 'missions' ? 'title' : 'name';
  if (!['missions', 'protagonists'].includes(section) || typeof title !== 'string' || title.length > 200 ||
      !Array.isArray(rows) || !rows.length || rows.length > 4 ||
      rows.some(row => typeof row?.[field] !== 'string' || !row[field].trim() ||
        ['name', 'title', 'sourcePage', 'id', 'description', 'description_fa', 'imageUrl'].some(k =>
          row[k] != null && (typeof row[k] !== 'string' || row[k].length > 4000)))) return res.sendStatus(400);
  try {
    const deadline = AbortSignal.timeout(45000);
    const request = (url, options) => fetch(url, { ...options, signal: AbortSignal.any([deadline, options.signal]) });
    const evidence = rows.map(() => ({}));
    const data = await Promise.all(rows.map((row, i) => enrich(row, req.body, request, evidence[i])));
    let generatorError = false;
    if (req.body.generate === true && !res.destroyed) {
      const controller = new AbortController();
      res.once('close', () => controller.abort());
      try {
        await generator.writeDescriptions(req.body, data, AbortSignal.any([controller.signal, AbortSignal.timeout(100000)]), generator.generate, evidence);
      } catch {
        generatorError = true;
      }
    }
    if (!res.destroyed) res.json({ data, generatorError });
  } catch (error) { next(error); }
}

module.exports = { handler, enrich };
