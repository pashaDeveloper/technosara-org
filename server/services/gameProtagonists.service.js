const { createHash } = require('node:crypto');
const storage = require('../utils/imageUpload');
const remote = require('./remoteImage.service');
const { download: downloadWikiImage } = require('./gameMissionImages.service');
const { fandomImage, gameWikis } = require('../utils/gameCharacterImageSources');
const { roster, nameKey, rosterSource } = require('./gameRoster.service');
const entityId = /^Q[1-9]\d*$/;
const protagonist = 'Q215972';
const gtaGames = new Map([
  ['grand theft auto v', 'Q17452'],
  ['grand theft auto vi', 'Q23648408'],
]);
const knownGames = new Map([
  ...gtaGames,
  ['red dead redemption 2', 'Q27438121'],
  ['the witcher 3 wild hunt', 'Q4267401'],
]);
const itemId = snak => snak?.datavalue?.value?.id;
const claims = (entity, key) => (entity?.claims?.[key] || []).filter(claim => claim.rank !== 'deprecated');
const label = entity => entity?.labels?.en?.value || entity?.labels?.mul?.value;

function normalize(title) {
  const name = title.normalize('NFKC').toLowerCase().replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) & 15))
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\bwithcer\b/g, 'witcher')
    .replace(/^(?:the )?witcher (?:3|iii)(?: wild hunt)?(?: (?:complete edition|game of the year edition|remastered))?$/, 'the witcher 3 wild hunt');
  return name.replace(/^(?:grand theft auto|gta|جی تی ای)\s*(v|vi|5|6)(?: (?:enhanced|legacy|premium edition|xbox one(?: xbox series x s)?|xbox series x s|ps4(?: ps5)?|ps5))*$/, (_, number) =>
    'grand theft auto ' + (['v', '5'].includes(number) ? 'v' : 'vi'));
}

function api(origin, request = fetch) {
  return async params => {
    const url = new URL(origin);
    url.search = new URLSearchParams({ format: 'json', ...params });
    const response = await request(url, {
      headers: { 'User-Agent': 'Technosara/1.0 (game catalog; Wikidata character lookup)' },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error('Character API unavailable');
    const data = await response.json();
    if (data.error) throw new Error('Invalid character API response');
    return data;
  };
}
const wikidata = 'https://www.wikidata.org/w/api.php';
const commons = 'https://commons.wikimedia.org/w/api.php';
const wikipedia = 'https://en.wikipedia.org/w/api.php';
const gtaWiki = 'https://gta.wiki/api.php';
const maxBytes = 10 * 1024 * 1024;
const commonsPath = 'https://commons.wikimedia.org/wiki/Special:FilePath/';
const imageUrl = name => commonsPath + encodeURIComponent(name);
const originalUrl = value => /^https:\/\/(?:upload\.wikimedia\.org\/wikipedia\/commons\/(?!thumb\/)|gta\.wiki\/images\/(?!thumb\/|Wiki\.png\b|Logo-))/i.test(value || '') || Boolean(value && fandomImage(value));
const supportedImage = /^image\/(?:jpeg|png|webp|gif|avif)$/i;
async function lookup(title, request = fetch, { skipImages = false } = {}) {
  const source = rosterSource(title);
  const target = normalize(title.replace(/[™®©]/g, ''));
  const [rosterResult, wikiResult] = await Promise.allSettled([
    roster(title, request),
    wikidataCharacters(title, target, request, skipImages || Boolean(source)),
  ]);
  const entries = rosterResult.value || [];
  const results = wikiResult.value || [];
  if (!entries.length && target !== 'grand theft auto v' && !results.length && (wikiResult.reason || rosterResult.reason)) {
    throw wikiResult.reason || rosterResult.reason;
  }
  const byName = new Map(entries.map(row => [nameKey(row.name), row]));
  for (const row of results) {
    const match = byName.get(nameKey(row.name));
    if (match?.imageUrl) row.imageUrl = match.imageUrl;
    byName.delete(nameKey(row.name));
  }
  const combined = [...results, ...byName.values()];
  const missing = skipImages ? [] : combined.filter(row => !row.imageUrl && row.entity);
  for (let i = 0; i < missing.length; i += 5) {
    await Promise.all(missing.slice(i, i + 5).map(async row => {
      const options = await imageOptions(row.entity, title, request).catch(() => []);
      if (options.length) row.imageUrl = options[0].url;
    }));
  }
  if (combined.length || target !== 'grand theft auto v') return combined.map(({ entity, ...row }) => row);
  // The GTA Wiki character index confirms these playable protagonists.
  return [
    { id: 'Q15008050', name: 'Michael De Santa', role: 'protagonist' },
    { id: 'Q15229356', name: 'Franklin Clinton', role: 'protagonist' },
    { id: 'Q15622224', name: 'Trevor Philips', role: 'protagonist' },
  ];
}

async function wikidataCharacters(title, target, request, deferImages) {
  const get = api(wikidata, request);

  const knownId = knownGames.get(target);
  let ids = [knownId];
  if (!knownId) {
    const { search } = await get({ action: 'wbsearchentities', search: title.trim(), language: 'en', type: 'item', limit: '8' });
    if (!Array.isArray(search)) throw new Error('Invalid Wikidata title search');
    ids = search.map(item => item.id).filter(id => entityId.test(id || ''));
  }
  if (!ids.length) return [];
  const { entities } = await get({ action: 'wbgetentities', ids: ids.join('|'), props: 'labels|aliases|claims', languages: 'en|mul' });
  if (!entities) throw new Error('Invalid Wikidata entities');
  const game = knownId ? entities[knownId] : ids.map(id => entities[id]).find(entity => {
    const names = [label(entity), ...(entity?.aliases?.en || []).map(alias => alias.value)];
    return names.some(name => name && normalize(name) === target) &&
      (claims(entity, 'P31').some(claim => itemId(claim.mainsnak) === 'Q7889') || claims(entity, 'P400').length);
  });
  const roles = new Map();
  for (const claim of claims(game, 'P674')) {
    const id = itemId(claim.mainsnak);
    if (!entityId.test(id || '')) continue;
    const qualifiers = claim.qualifiers?.P5800?.map(itemId) || [];
    if (qualifiers.includes(protagonist)) roles.set(id, 'protagonist');
    else if (!roles.has(id)) roles.set(id, qualifiers.includes('Q245204') ? 'antagonist' : qualifiers.includes('Q2595584') ? 'supporting' : 'character');
  }
  const gameId = game?.id || knownId || ids.find(id => entities[id] === game);
  const linkedFromCharacters = !roles.size && entityId.test(gameId || '');
  if (linkedFromCharacters) {
    const { query } = await get({ action: 'query', list: 'search', srsearch: `haswbstatement:P1441=${gameId}`,
      srnamespace: '0', srlimit: '30', srprop: '' });
    if (!Array.isArray(query?.search)) throw new Error('Invalid Wikidata character search');
    for (const row of query.search) if (entityId.test(row.title || '')) roles.set(row.title, 'character');
  }
  const characterIds = [...roles.keys()].sort((a, b) => Number(roles.get(b) === 'protagonist') - Number(roles.get(a) === 'protagonist'));
  if (!characterIds.length) return [];
  const result = [];
  for (let index = 0; index < characterIds.length; index += 50) {
    const batch = characterIds.slice(index, index + 50);
    const { entities: characters } = await get({ action: 'wbgetentities', ids: batch.join('|'), props: 'labels|descriptions|claims|sitelinks', languages: 'en|mul', sitefilter: 'enwiki' });
    if (!characters) throw new Error('Invalid Wikidata characters');
    for (let offset = 0; offset < batch.length; offset += 5) {
      const rows = await Promise.all(batch.slice(offset, offset + 5).map(async id => {
        const character = characters[id];
        const name = label(character);
        if (!name) return null;
        if (linkedFromCharacters && !claims(character, 'P1441').some(claim => itemId(claim.mainsnak) === gameId)) return null;
        const images = deferImages ? [] : await imageOptions(character, title, request).catch(() => []);
        const primary = images[0] || wikidataImages(character)[0];
        const description = character.descriptions?.en?.value;
        return { id, name, role: roles.get(id), ...(deferImages && { entity: character }), ...(description && { description }),
          ...(primary && { imageUrl: primary.url }) };
      }));
      result.push(...rows.filter(Boolean));
    }
  }
  return result;
}

async function suggestions(id, title, request = fetch, name) {
  if (/^(roster|manual)-/.test(id) && name) return imageOptions({ labels: { en: { value: name } } }, title, request);
  const { entities } = await api(wikidata, request)({ action: 'wbgetentities', ids: id, props: 'labels|claims|sitelinks', languages: 'en|mul', sitefilter: 'enwiki' });
  const entity = entities?.[id];
  if (!entity || entity.missing !== undefined) return [];
  return imageOptions(entity, title, request);
}

function wikidataImages(entity) {
  return claims(entity, 'P18').flatMap(claim => {
    const file = claim.mainsnak?.datavalue?.value;
    return typeof file === 'string' ? [{ title: file, url: imageUrl(file), source: 'Wikidata' }] : [];
  });
}

async function imageOptions(entity, title, request) {
  const options = wikidataImages(entity);
  const category = claims(entity, 'P373')[0]?.mainsnak?.datavalue?.value;
  const englishName = label(entity);
  const queries = [];
  if (typeof category === 'string') queries.push([commons, 'Wikimedia Commons', {
    generator: 'categorymembers', gcmtitle: 'Category:' + category, gcmtype: 'file', gcmlimit: '20',
  }]);
  const gameTitle = normalize(title);
  const community = gameWikis.find(([pattern]) => pattern.test(gameTitle));
  const wiki = gtaGames.has(gameTitle) ? { origin: gtaWiki, name: 'GTA Wiki' } : community && {
    origin: `https://${community[1]}.fandom.com/api.php`, name: community[2],
  };
  if (englishName && wiki) queries.push([wiki.origin, wiki.name, {
    generator: 'images', titles: englishName, gimlimit: '50', redirects: '1',
  }]);
  const results = await Promise.allSettled(queries.map(async ([origin, source, params]) => {
    const { query } = await api(origin, request)({ action: 'query', prop: 'imageinfo', iiprop: 'url|mime|size', formatversion: '2', ...params });
    const pageTitle = query?.redirects?.at(-1)?.to || englishName;
    const firstName = pageTitle?.toLowerCase().split(/\s+/)[0];
    return (query?.pages || []).flatMap(page => {
      const info = page.imageinfo?.[0];
      if (!supportedImage.test(info?.mime || '') || info.size > maxBytes || !originalUrl(info.url)) return [];
      if (origin !== commons && !normalize(page.title).includes(normalize(firstName))) return [];
      return [{ title: page.title.replace(/^File:/, ''), url: info.url, source }];
    }).sort((a, b) => imagePriority(b.title) - imagePriority(a.title));
  }));
  for (const result of results) if (result.status === 'fulfilled') options.push(...result.value);
  const wikiTitle = entity?.sitelinks?.enwiki?.title;
  const pageSources = [];
  if (englishName && wiki && !options.some(option => option.source === wiki.name)) pageSources.push([wiki.origin, wiki.name, englishName]);
  if (!options.length && wikiTitle) pageSources.push([wikipedia, 'Wikipedia', wikiTitle]);
  const pages = await Promise.allSettled(pageSources.map(async ([origin, source, title]) => {
    const { query } = await api(origin, request)({ action: 'query', prop: 'pageimages', piprop: 'original',
      titles: title, redirects: '1', formatversion: '2' });
    const url = query?.pages?.[0]?.original?.source;
    return originalUrl(url) ? { title, url, source } : null;
  }));
  for (const result of pages) if (result.status === 'fulfilled' && result.value) options.push(result.value);
  if (!options.length && englishName && gameTitle) {
    const clean = value => value.replace(/["\\]/g, ' ').trim();
    const { query } = await api(commons, request)({
      action: 'query', generator: 'search', gsrnamespace: '6', gsrlimit: '10',
      gsrsearch: `"${clean(englishName)}" "${clean(gameTitle)}"`,
      prop: 'imageinfo', iiprop: 'url|mime|size', formatversion: '2',
    }).catch(() => ({}));
    for (const page of query?.pages || []) {
      const info = page.imageinfo?.[0];
      if (supportedImage.test(info?.mime || '') && info.size <= maxBytes && originalUrl(info.url)
          && normalize(page.title).includes(normalize(englishName))) {
        options.push({ title: page.title.replace(/^File:/, ''), url: info.url, source: 'Wikimedia Commons' });
      }
    }
  }
  if (!options.length && [...results, ...pages].some(result => result.status === 'rejected')) throw new Error('Character image source unavailable');
  options.sort((a, b) => Number(b.source === wiki?.name) - Number(a.source === wiki?.name));
  return [...new Map(options.map(option => [option.url, option])).values()].slice(0, 16);
}

function imagePriority(title) {
  return /netflix|cosplay|witcher\s+1|witcher\s+2/i.test(title) ? -1 : /portrait|wild.hunt|witcher.?3|tw3/i.test(title) ? 1 : 0;
}

async function storeImages(gameId, characters) {
  if (!Array.isArray(characters)) return characters;
  let cloudinary;
  const saved = [];
  async function store(character) {
    const source = character.imageUrl;
    if (!source?.startsWith(commonsPath) && !originalUrl(source)) {
      return character;
    }
    try {
      let url = source;
      if (source.startsWith(commonsPath)) {
        const file = decodeURIComponent(source.slice(commonsPath.length));
        const { query } = await api(commons)({ action: 'query', titles: 'File:' + file, prop: 'imageinfo', iiprop: 'url', formatversion: '2' });
        url = query?.pages?.[0]?.imageinfo?.[0]?.url;
        if (!originalUrl(url)) throw new Error('Character image not found');
      }
      const fandom = fandomImage(url);
      const downloaded = fandom ? await downloadWikiImage(fandom, maxBytes) : await remote.download(url, 0, maxBytes);
      const { buffer, mimetype = downloaded.type } = downloaded;
      if (!supportedImage.test(mimetype)) throw new Error('Unsupported character image');
      const hash = createHash('sha256').update(buffer).digest('hex');
      cloudinary ||= storage.createClients('cloudinary').cloudinary;
      const uploaded = await cloudinary.put(`games/characters/${gameId}/${character.id}/${hash}`, buffer, mimetype);
      return { ...character, imageUrl: uploaded.url, imageSourceUrl: source };
    } catch (cause) {
      // Keep the source available for retry without discarding the rest of the roster.
      if (fandomImage(source)) return character;
      throw Object.assign(new Error(`Could not store image for ${character.name}`, { cause }), { status: 502 });
    }
  }
  for (let i = 0; i < characters.length; i += 5) {
    saved.push(...await Promise.all(characters.slice(i, i + 5).map(store)));
  }
  return saved;
}

module.exports = { lookup, suggestions, storeImages, fandomImage };
