const { createHash } = require('node:crypto');
const { fandomImage, gameWikis } = require('../utils/gameCharacterImageSources');

const nameKey = name => name.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
function rosterSource(title) {
  const clean = title.replace(/[™®©]/g, '').toLowerCase().replace(/[-_:]+/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/ (?:standard|ultimate|deluxe|premium|legend|definitive|champion|advanced|collector s|icon) edition$/, '');
  const ufc = clean.match(/^(?:ea sports )?ufc\s*(\d{1,2})$/);
  if (ufc) return { type: 'ea', key: 'ufc-' + ufc[1] };
  const wwe = clean.match(/^wwe\s*2k\s*(\d\d)$/);
  if (wwe) return { type: 'wwe', key: 'wwe2k' + wwe[1] };
  const wiki = gameWikis.find(([pattern]) => pattern.test(clean));
  if (!wiki) return;
  const game = clean.replace(/([a-z])(\d)/g, '$1 $2').replace(/\b[a-z]/g, c => c.toUpperCase())
    .replace(/\b[ivx]+\b/gi, word => word.toUpperCase()).replace(/\b(Of|The|Or|And)\b/g, (word, _, index) => index ? word.toLowerCase() : word);
  return { type: 'wiki', key: game, community: wiki[1] };
}

async function read(url, request) {
  const response = await request(url, { signal: AbortSignal.timeout(10000), headers: { 'User-Agent': 'Technosara/1.0 (game catalog)' } });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Roster source unavailable');
  return response;
}

async function communityRows(source, request) {
  const categories = ['Characters', 'Fighters'].map(suffix => 'Category:' + source.key + ' ' + suffix);
  const groups = await Promise.allSettled(categories.map(async category => {
    const rows = [];
    let cursor;
    do {
      const url = new URL('https://' + source.community + '.fandom.com/api.php');
      url.search = new URLSearchParams({ format: 'json', action: 'query', generator: 'categorymembers',
        gcmnamespace: '0', gcmlimit: '200', prop: 'pageimages', piprop: 'original|thumbnail',
        pithumbsize: '800', formatversion: '2', gcmtitle: category, ...cursor });
      const response = await read(url, request);
      if (!response) break;
      const body = await response.json();
      if (body.error) throw new Error('Roster category unavailable');
      for (const page of body.query?.pages || []) {
        if (!page.title || page.title.includes('/') || /^(list of |characters of )/i.test(page.title)) continue;
        const imageUrl = [page.thumbnail?.source, page.original?.source].find(value => value && fandomImage(value));
        rows.push({ name: page.title, imageUrl });
      }
      cursor = body.continue;
    } while (cursor && rows.length < 400);
    return rows;
  }));
  if (groups.every(group => group.status === 'rejected')) throw groups[0].reason;
  return groups.flatMap(group => group.value || []);
}

function findPage(value) {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value.gameObjectBasePage?.items)) return value.gameObjectBasePage;
  for (const child of Object.values(value)) {
    const page = findPage(child);
    if (page) return page;
  }
}
async function eaRows({ key }, request) {
  const base = 'https://www.ea.com/games/ufc/' + key + '/';
  for (const path of [key + '-ratings-hub', 'roster-hub']) {
    async function readPage(number) {
      const response = await read(base + path + (number === 1 ? '' : '?page=' + number), request);
      const data = response && (await response.text()).match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s);
      return data && findPage(JSON.parse(data[1]));
    }
    const first = await readPage(1);
    if (!first?.items.length) continue;
    const items = [...first.items];
    const pages = Math.min(24, Math.ceil(first.totalItems / items.length));
    for (let i = 2; i <= pages; i += 4) {
      const batch = await Promise.allSettled(Array.from({ length: Math.min(4, pages - i + 1) }, (_, n) => readPage(i + n)));
      for (const result of batch) items.push(...result.value?.items || []);
    }
    return items.filter(row => row.name && /^https:\/\/drop-assets\.ea\.com\/images\//.test(row.image?.ar1X1))
      .map(row => ({ name: row.name.split(' | ')[0], imageUrl: row.image.ar1X1 }));
  }
  return [];
}

async function wrestlingRows({ key }, request) {
  const response = await read('https://www.thesmackdownhotel.com/' + key + '/roster/', request);
  if (!response) return [];
  const rows = [];
  for (const block of (await response.text()).split('href="/roster/' + key + '/').slice(1)) {
    const card = block.split('</a>', 1)[0];
    const image = card.match(/<img\b[^>]*\bsrc="([^"]+)"/i)?.[1];
    const label = card.match(/class="roster_name">([^<]+)/)?.[1];
    if (!image || !label) continue;
    const url = new URL(image, response.url || 'https://www.thesmackdownhotel.com');
    if (url.origin !== 'https://www.thesmackdownhotel.com' || !url.pathname.startsWith('/images/')) continue;
    const name = label.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").trim();
    rows.push({ name, imageUrl: url.href });
  }
  return rows;
}

async function roster(title, request = fetch) {
  const source = rosterSource(title);
  if (!source) return [];
  const load = { wiki: communityRows, ea: eaRows, wwe: wrestlingRows }[source.type];
  const unique = new Map();
  for (const row of await load(source, request)) {
    const key = nameKey(row.name);
    if (!key || row.name.length > 300 || unique.get(key)?.imageUrl) continue;
    const hash = createHash('sha256').update(source.key + ':' + key).digest('hex').slice(0, 24);
    unique.set(key, { id: 'roster-' + hash, role: 'character', ...row });
  }
  return [...unique.values()];
}
module.exports = { roster, nameKey, rosterSource };
