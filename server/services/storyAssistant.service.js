const { randomUUID } = require('node:crypto');
const path = require('node:path');
const { load } = require('cheerio');

const labels = {
  missions: ['Main story missions', 'Campaign walkthrough', 'Main quests', 'Story chapters', 'Story quests by region'],
  protagonists: ['Playable characters', 'Characters', 'Fighters', 'Character roster'],
  skip: ['Side quests', 'Collectibles', 'Development', 'References', 'Voice cast', 'Awards', 'Reception'],
};
const models = new Map();
function localModel(task, name) {
  if (!models.has(name)) models.set(name, import('@huggingface/transformers').then(({ pipeline }) =>
    pipeline(task, name, {
      dtype: 'q8', cache_dir: path.resolve(__dirname, '../.cache'),
      session_options: { intraOpNumThreads: 2 },
    })).catch(error => { models.delete(name); throw error; }));
  return models.get(name);
}
async function encode(texts) {
  const model = await localModel('feature-extraction', 'Xenova/all-MiniLM-L6-v2');
  return (await model(texts, { pooling: 'mean', normalize: true })).tolist();
}

let examples;
async function classify(headings, section) {
  if (!headings.length) return [];
  const training = Object.entries(labels).flatMap(([key, names]) => names.map(name => ({ key, name })));
  examples ??= await encode(training.map(item => item.name));
  const vectors = await encode(headings);
  return vectors.map(vector => {
    const scores = examples.map(sample => sample.reduce((sum, n, i) => sum + n * vector[i], 0));
    const best = Math.max(...scores);
    return best >= 0.56 && training[scores.indexOf(best)].key === section;
  });
}

const normalize = text => text.replace(/[®™©]/g, '').normalize('NFKD').replace(/\p{M}/gu, '')
  .toLowerCase().replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const guide = 'https://www.powerpyx.com';
const wiki = 'https://en.wikipedia.org';
const clean = node => node.text().replace(/\s+/g, ' ').trim();

async function storyNames($, recognize) {
  const paragraphs = [];
  let active = false;
  for (const element of $('.mw-parser-output').find('h2,h3,p').toArray()) {
    const text = clean($(element));
    if (element.name !== 'p') {
      if (element.name === 'h2') active = false;
      if (/^(plot|story|synopsis|characters|premise and characters)$/i.test(text)) active = true;
    } else if (active && !$(element).parents('table').length) {
      paragraphs.push(text.replace(/\([^()]*\)/g, ' '));
    }
  }
  return namesFromText(paragraphs.join(' '), recognize);
}

async function namesFromText(input, recognize) {
  const text = input.slice(0, 6000);
  if (!text) return [];
  const ner = recognize || await localModel('token-classification', 'Xenova/bert-base-NER');
  const names = new Set();
  for (const part of text.match(/.{1,850}(?:\s|$)/gu) || []) {
    const entities = [];
    for (const token of await ner(part)) {
      if (!token.entity.endsWith('-PER')) continue;
      const previous = entities.at(-1);
      if (previous && token.index === previous.index + 1 &&
          (token.entity === 'I-PER' || token.word.startsWith('##'))) {
        previous.name += token.word.startsWith('##') ? token.word.slice(2) : ' ' + token.word;
        previous.index = token.index;
      } else if (token.entity === 'B-PER' && token.score > 0.8) {
        entities.push({ name: token.word, index: token.index });
      }
    }
    for (const { name } of entities) {
      if (/^\p{Lu}[\p{L} '-]{2,55}$/u.test(name) && new RegExp('\\b' + name + '\\b', 'u').test(part)) names.add(name);
    }
  }
  // Recover split person tags only when the full name appears in the source.
  for (const match of text.matchAll(/\b(\p{Lu}\p{L}+)\s+(?:(\p{Lu}\.)\s+)?(\p{Lu}\p{L}+)\b/gu)) {
    if (names.has(match[1]) && (names.has(match[3]) || match[2])) names.add(match[0]);
  }
  return [...names].filter(name => ![...names].some(other => other !== name && other.split(' ').includes(name)))
    .map(name => {
      const description = text.split(/(?<!\b[A-Z]\.)(?<=[.!?])\s+/).find(sentence => sentence.includes(name) &&
        sentence.length < 380 && /[.!?]$/.test(sentence));
      return { name, role: 'character', id: 'manual-' + randomUUID(), ...(description && { description }) };
    });
}

async function page(url, request) {
  const response = await request(url, { signal: AbortSignal.timeout(12000), redirect: 'manual',
    headers: { 'User-Agent': 'Technosara/1.0 (game catalog; https://technosara.com)' } });
  if (response.status === 404 || response.status === 301 || response.status === 302) return;
  if (!response.ok) throw new Error('Source unavailable');
  const $ = load(await response.text());
  $('sup, .mw-editsection, script, style, .navbox, .reflist, .reference').remove();
  return $;
}

async function extract($, section, identify = classify) {
  const missions = section === 'missions';
  const root = missions ? $('.entry-content').first() : $('.mw-parser-output');
  const headings = root.find('h2,h3,h4').slice(0, 60).toArray();
  const names = headings.map(el => clean($(el)).slice(0, 120));
  const chapterGuide = missions && /walkthrough all chapters$/.test(normalize(clean($('h1').first())));
  const matches = chapterGuide ? names.map(name => /^(?:chapter select|chapter selection|all chapters|chapters? list)$/i.test(name))
    : await identify(names, section);
  const rows = new Map();
  let allowUnheadedList = chapterGuide;
  let active = 0;
  let chapter = '';
  for (const el of root.find(missions ? 'h2,h3,h4,p,ol,ul' : 'h2,h3,h4,ol,ul').toArray()) {
    const node = $(el);
    if (node.is('p')) {
      if (/^more guides/i.test(clean(node))) break;
      continue;
    }
    if (node.is('h2,h3,h4')) {
      allowUnheadedList = false;
      const i = headings.indexOf(el);
      if (i < 0) break;
      const level = Number(el.name[1]);
      if (level <= active) active = 0;
      if (/\b(side|optional|collectibles|dlc|expansion|voice|actors?|trophies|achievements|favors|references)\b/i.test(names[i])) {
        active = 0;
      } else if (matches[i]) {
        active = level;
        chapter = missions && /region|chapter \d|act \d/i.test(names[i]) ? names[i] : '';
      } else if (active) chapter = names[i];
      continue;
    }
    if ((!active && !allowUnheadedList) || node.parents('li,nav').length || (node.parents('table').length && !node.closest('table.wikitable').length)) continue;
    for (const li of node.children('li').toArray()) {
      const entry = $(li);
      const link = entry.find('a[href]').first();
      if (missions) {
        const href = link.attr('href');
        if (!href || !URL.canParse(href, guide)) continue;
        const url = new URL(href, guide);
        const slug = url.pathname.match(/^\/([a-z0-9-]{1,200})\/?$/)?.[1];
        if (chapterGuide && !active && !/-chapter-\d+(?:-|$)/.test(slug || '')) continue;
        const title = clean(link);
        if (url.origin === guide && slug && title && title.length <= 300 && !rows.has(slug))
          rows.set(slug, { title, chapter, sourcePage: slug, order: rows.size + 1 });
      } else {
        const name = clean(entry).split(/\s+(?:[–—-]|as|voiced by)\s+|\s*\(|:\s/i)[0].trim();
        if (!/^[\p{Lu}\d][\p{L}\p{M}\d.'’ &-]{0,59}$/u.test(name) || name.split(' ').length > 6) continue;
        const key = normalize(name);
        if (!rows.has(key)) rows.set(key, { name, role: 'character', id: 'manual-' + randomUUID() });
      }
      if (rows.size >= 150) return [...rows.values()];
    }
  }
  return [...rows.values()];
}

async function pressureMissions(title, request, identify) {
  const slug = normalize(title).replace(/ /g, '-');
  if (!/^[a-z0-9-]{1,160}$/.test(slug)) return;
  for (const key of new Set([slug, slug.replaceAll('-', '')])) {
    const url = 'https://www.gamepressure.com/' + key + '/';
    const $ = await page(url, request);
    if (!$ || normalize(clean($('h1').first())).replace(/ (?:game )?guide$/, '') !== normalize(title)) continue;
    const headings = $('.msg-head-link').toArray().filter(el =>
      /^(?:main(?: story)? (?:quests|missions|chapters|operations)|walkthrough|story missions)(?:$| [:–-])/i.test(clean($(el))));
    const matches = await identify(headings.map(el => clean($(el)).split(/ [–-] /)[0]), 'missions');
    const rows = new Map();
    headings.forEach((el, index) => {
      if (!matches[index]) return;
      const chapter = clean($(el));
      const parent = $(el).closest('li');
      if (parent.parents('li').children('.msg-l').text().match(/\b(dlc|side|expansion)\b/i)) return;
      for (const entry of parent.children('ul').children('li').children('a').toArray()) {
        const href = $(entry).attr('href');
        if (!href?.startsWith('/' + key + '/') || /\/(?:side-|map-|list-of-)/.test(href)) continue;
        const name = clean($(entry).clone().find('span').remove().end())
          .replace(/^\d+\s*[:.]\s*/, '').replace(/\s*[-–] part \d+$/i, '');
        if (!name || name.length > 300 || /^(?:map|before you start|side quests|introduction|tips|overview)$/i.test(name)) continue;
        if (!rows.has(normalize(name))) rows.set(normalize(name), {
          title: name, chapter, sourcePage: href, order: rows.size + 1,
        });
      }
    });
    if (rows.size) return { url, rows: [...rows.values()], missionSource: { provider: 'gamepressure', listPage: key } };
  }
}

async function careerCharacters(request) {
  const url = 'https://newsroom.2k.com/news/nbar-2k27-mycareer-adds-five-playable-eras-an-expansive-new-story-and-first-ever-co-op-play';
  const $ = await page(url, request);
  if (!$ || !normalize(clean($('h1').first())).startsWith('nba 2k27 mycareer ')) return;
  const article = clean($('p,li'));
  const found = [
    [article.match(/\b(MP)[’']s cousin/)?.[1], 'protagonist'],
    [article.match(/cousin ([A-Z][a-z]+),/)?.[1], 'supporting'],
    [article.match(/Running Mate ([A-Z][a-z]+ [A-Z][a-z]+)/)?.[1], 'supporting'],
  ];
  const bios = ['شخصیت قابل ساخت بازیکن در بخش MyCAREER که مسیر خود را از دبیرستان تا NBA طی می‌کند.',
    'پسرعموی MP و از چهره‌های اصلی داستان Fire & Concrete با صداپیشگی وینس استیپلز.',
    'هم‌تیمی MP در بخش MyCAREER که دوست بازیکن می‌تواند در حالت دونفره کنترلش کند.'];
  const rows = found.flatMap(([name, role], i) => name ? [{ name, role, description_fa: bios[i], id: 'manual-' + randomUUID() }] : []);
  if (rows.length) return { url, rows, source: '2K MyCAREER' };
}

async function collect(title, section, request = fetch, identify = classify) {
  const cleanTitle = title.replace(/[™®©]/g, '').trim();
  if (section === 'missions') {
    const wikiList = await require('./storyWiki.service').findChapters(cleanTitle, request).catch(() => null);
    if (wikiList) return wikiList;
    const slug = normalize(title).replace(/ /g, '-');
    if (!/^[a-z0-9-]{1,160}$/.test(slug)) return;
    for (const suffix of ['walkthrough', 'walkthrough-all-chapters', 'full-walkthrough-all-story-missions', 'full-walkthrough-all-missions']) {
      const listPage = slug + '-' + suffix;
      const url = guide + '/' + listPage + '/';
      const $ = await page(url, request);
      if (!$ || normalize(clean($('h1').first())) !== normalize(title + ' ' + suffix)) continue;
      const rows = await extract($, section, identify);
      if (rows.length) return { rows, url, missionSource: { provider: 'powerpyx', listPage } };
    }
  } else {
    if (normalize(title) === 'nba 2k27') {
      const career = await careerCharacters(request);
      if (career) return career;
    }
    const wikiTitle = cleanTitle.replace(/\b[A-Z]{4,}\b/g, word => word[0] + word.slice(1).toLowerCase());
    const url = wiki + '/wiki/' + encodeURIComponent(wikiTitle.replace(/\s+/g, '_'));
    const $ = await page(url, request);
    if ($ && normalize(clean($('h1').first())) === normalize(title) &&
      /\b(?:video|fighting|action|adventure|role-playing|shooter|sports|platform) game\b/i.test($('.mw-parser-output p').slice(0, 5).text())) {
      const rows = await extract($, section, identify);
      if (rows.length) return { rows, url };
      const names = await storyNames($);
      if (names.length) return { rows: names, url, source: 'نام‌های پیشنهادی از متن داستان' };
    }
  }
}

async function handler(req, res) {
  const { title, section, aliases = [], description = '' } = req.body || {};
  if (typeof title !== 'string' || !title.trim() || title.length > 200 || !['missions', 'protagonists'].includes(section))
    return res.sendStatus(400);
  if (typeof description !== 'string' || description.length > 6000 ||
      !Array.isArray(aliases) || aliases.length > 3 || aliases.some(name => typeof name !== 'string' || name.length > 200))
    return res.sendStatus(400);
  try {
    let data;
    let failure;
    const deadline = AbortSignal.timeout(100000);
    const request = (url, options) => fetch(url, { ...options, signal: AbortSignal.any([deadline, options.signal]) });
    for (const name of new Set([title, ...aliases].map(value => value.trim()).filter(Boolean))) {
      if (deadline.aborted || res.destroyed) break;
      try { data = await collect(name, section, request); } catch (error) { failure = error; }
      if (!data) {
        try {
          if (section === 'missions') data = await pressureMissions(name, request, classify);
          else {
            const rows = await require('./gameProtagonists.service').lookup(name, request, { skipImages: true });
            if (rows.length) data = { rows: rows.map(({ id, name, role, description, imageUrl }) => ({ id, name, role, description, imageUrl })),
              source: 'Wikidata / فهرست شخصیت‌های بازی' };
          }
        } catch (error) { failure = error; }
      }
      if (data) {
        data.matchedTitle = name;
        break;
      }
    }
    if (!data && section === 'protagonists' && /[a-z]{3}/i.test(description)) {
      const rows = await namesFromText(description.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' '));
      if (rows.length) data = { rows, source: 'استخراج از توضیحات بازی با مدل محلی' };
    }
    if (!data && failure) throw failure;
    return res.json({ data: data || null });
  } catch {
    return res.status(502).json({ message: 'دریافت منبع یا اجرای مدل محلی انجام نشد.' });
  }
}

async function targets(req, res, next) {
  try {
    const data = await require('../models/game.model').aggregate([
      { $project: { title: 1, missions: { $size: { $ifNull: ['$missions', []] } },
        legacy: { $size: { $ifNull: ['$protagonists', []] } } } },
      { $lookup: { from: 'gameprotagonists', localField: '_id', foreignField: '_id', as: 'records',
        pipeline: [{ $project: { count: { $size: { $ifNull: ['$protagonists', []] } } } }] } },
      { $project: { title: 1, missions: 1, protagonists: { $ifNull: [{ $first: '$records.count' }, '$legacy'] } } },
      { $match: { $or: [{ missions: 0 }, { protagonists: 0 }] } },
      { $sort: { title: 1, _id: 1 } },
    ]);
    res.json({ data });
  } catch (error) { next(error); }
}

async function apply(req, res, next) {
  const { section, rows, title, missionSource } = req.body || {};
  const { id } = req.params;
  const field = section === 'missions' ? 'title' : 'name';
  if (!/^[a-f0-9]{24}$/i.test(id) || !['missions', 'protagonists'].includes(section) ||
      typeof title !== 'string' || !Array.isArray(rows) || !rows.length || rows.length > 500 ||
      rows.some(row => typeof row?.[field] !== 'string' || !row[field].trim() || row[field].length > 300))
    return res.sendStatus(400);
  const Game = require('../models/game.model');
  const conflict = () => res.status(409).json({ message: 'بازی تغییر کرده یا این بخش قبلاً تکمیل شده است.' });
  try {
    if (section === 'missions') {
      const { imageSource, storeMissionImages } = require('./gameMissionImages.service');
      const missions = await storeMissionImages(id, rows.map(({ title, chapter, sourcePage, description, imageUrl }, i) =>
        ({ title, chapter, sourcePage, description, order: i + 1, ...(imageSource(imageUrl) && { imageUrl }) })));
      const result = await Game.updateOne({ _id: id, title, 'missions.0': { $exists: false } },
        { $set: { missions, missionSource: { provider: missionSource?.provider, listPage: missionSource?.listPage } } },
        { runValidators: true });
      if (!result.matchedCount) return conflict();
    } else {
      const game = await Game.collection.findOne({ _id: new Game.base.Types.ObjectId(id), title },
        { projection: { protagonists: 1 } });
      if (!game || game.protagonists?.length) return conflict();
      const protagonists = await require('./gameProtagonists.service').storeImages(id,
        rows.map(({ id, name, role, description, description_fa, imageUrl }) =>
          ({ id, name, role, description, description_fa, imageUrl })));
      await require('../models/gameProtagonists.model').updateOne({ _id: id, 'protagonists.0': { $exists: false } },
        { $set: { protagonists } }, { upsert: true, runValidators: true });
    }
    return res.json({ data: { saved: true } });
  } catch (error) {
    if (error.code === 11000) return conflict();
    next(error);
  }
}

module.exports = { handler, collect, classify, targets, apply, storyNames, pressureMissions };
