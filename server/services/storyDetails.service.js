const { load } = require('cheerio');
const { translatePersian } = require('./translation.service');
const { imageSource } = require('./gameMissionImages.service');
const { gameWikis, fandomImage } = require('../utils/gameCharacterImageSources');
const { suggestions } = require('./gameProtagonists.service');
const generator = require('./storyGenerator.service');

const communities = new Map([
  ['red-dead-redemption-2', 'reddead'], ['ghost-of-tsushima', 'ghostfranchise'],
  ['the-witcher-3', 'witcher'], ['gta-5', 'gta'], ['gta-6', 'gta'],
]);
const fa = text => /\p{Script=Arabic}/u.test(text || '');
const plain = value => value.replace(/\s+/g, ' ').trim();
const key = value => value.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim();
const picture = url => url && !/(?:logo|placeholder|icon|avatar|trophy|button|flag|banner)[-_.]/i.test(url);

function intro(text) {
  const sentences = plain(text).replace(/\[[\d,\s]+\]/g, '').match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [];
  let result = '';
  for (const sentence of sentences.slice(0, 2)) {
    if (Buffer.byteLength(result + sentence) > 480) break;
    result += sentence;
  }
  return result.trim();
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
  const images = $('.pi-image img,table.infobox img,.infobox-image img,.mw-parser-output .thumb img')
    .toArray().map(el => $(el).attr('data-src') || $(el).attr('src')).filter(picture);
  if (key(gameTitle) === 'dying light') images.sort((a, b) => Number(/The_Beast/i.test(a)) - Number(/The_Beast/i.test(b)));
  for (const src of images) {
    if (!URL.canParse(src, origin)) continue;
    const image = new URL(src, origin);
    if (image.username || image.password) continue;
    if (community === 'gta' ? image.origin !== origin || !image.pathname.startsWith('/images/')
      : !fandomImage(image.href) || !image.pathname.startsWith('/' + (community === 'ghostfranchise' ? 'ghostoftsushima' : community) + '/images/')) continue;
    return { description, imageUrl: image.href };
  }
  return { description };
}

async function mission(row, source, wikiGame, request) {
  const path = row.sourcePage;
  if (!path) return {};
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
  const imageUrl = root.find('img').toArray()
    .flatMap(el => [$(el).attr('data-src'), $(el).attr('src')])
    .concat($('meta[property="og:image"]').attr('content'))
    .filter(src => picture(src) && URL.canParse(src, url))
    .map(src => new URL(src, url).href).find(src => imageSource(src));
  return { description, imageUrl, objectives };
}

async function character(row, title, request) {
  const game = key(title);
  const community = /^(grand theft auto|gta) /.test(game) ? 'gta'
    : gameWikis.find(([pattern]) => pattern.test(game))?.[1];
  const details = await wikiDetails(community, row.name, request, title).catch(() => ({}));
  if (!row.imageUrl && !details.imageUrl && !/^nba 2k/.test(game) &&
      (/^Q\d+$/.test(row.id) || row.name.split(' ').length > 1 || community)) {
    const options = await suggestions(/^Q\d+$/.test(row.id) ? row.id : 'manual-name', title, request, row.name).catch(() => []);
    details.imageUrl = options.find(item => picture(item.url))?.url;
  }
  return details;
}

async function enrich(row, context, request = fetch) {
  const isMission = context.section === 'missions';
  const field = isMission ? 'description' : 'description_fa';
  const details = await (isMission ? mission(row, context.provider, context.wikiGame, request)
    : character(row, context.title, request)).catch(() => ({}));
  const patch = {};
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
    const data = await Promise.all(rows.map(row => enrich(row, req.body, request)));
    let generatorError = false;
    if (req.body.generate === true && !res.destroyed) {
      const controller = new AbortController();
      res.once('close', () => controller.abort());
      try {
        await generator.writeDescriptions(req.body, data, AbortSignal.any([controller.signal, AbortSignal.timeout(100000)]));
      } catch {
        generatorError = true;
      }
    }
    if (!res.destroyed) res.json({ data, generatorError });
  } catch (error) { next(error); }
}

module.exports = { handler, enrich };
