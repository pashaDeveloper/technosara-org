const playstationIds = require('../utils/playstationIds');
const origin = 'https://psxhub.ir';
const cleanTitle = value => String(value || '').replace(/[®™©]/g, '').replace(/[‘’]/g, "'").trim()
  .replace(/\s+(?:[-–:]\s*)?PS[45](?:\s*(?:&|\/|and)\s*PS[45])?$/i, '').trim();
const normalize = value => cleanTitle(value).normalize('NFKD').replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
  .normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
const array = value => Array.isArray(value) ? value : [];

function pieces(rows) {
  return array(rows).flatMap(row => {
    if (!URL.canParse(row?.url)) return [];
    const url = new URL(row.url);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port ||
        !url.hostname.endsWith('.dl.playstation.net') || !/\.pkg$/i.test(url.pathname)) return [];
    return [{ url: url.href, filename: url.pathname.split('/').at(-1), partNumber: row.partNumber,
      bytes: Number.isSafeInteger(row.size) && row.size > 0 ? row.size * 1024 ** 2 : undefined,
      provider: 'psxhub', hash: row.hash, sourceSize: row.size, sourcePieceId: row.id }];
  });
}

async function lookup(title, fetcher = fetch, { suggest = false, exact = false } = {}) {
  const name = typeof title === 'string' ? title.trim() : '';
  const query = normalize(name);
  if (!name || name.length > 200 || !query) return { downloads: [], dlc: [] };

  const cleaned = cleanTitle(name);
  const lookupTerms = new Set([name, cleaned]);
  // The provider can return an accented title from its shorter series name.
  const prefix = cleaned.replace(/\s+\S+$/, '');
  if (prefix !== cleaned && prefix.length >= 2 && (suggest || exact || prefix.includes(' '))) lookupTerms.add(prefix);
  for (const term of lookupTerms) {
    const source = `${origin}/api/Game/GetGameGroupWithPieces/${encodeURIComponent(term)}`;
    const result = await lookupSource(source, suggest ? normalize(term) : query, fetcher, { exact, suggest });
    if (result.downloads.length || result.dlc.length) return result;
  }
  return { downloads: [], dlc: [] };
}

async function lookupSource(source, query, fetcher, { exact, suggest }) {
  const response = await fetcher(source, { redirect: 'error', signal: AbortSignal.timeout(10000) });
  if (response.status === 404 || response.status === 204) return { downloads: [], dlc: [] };
  if (!response.ok) throw new Error('PSXHub unavailable');
  const body = await response.json();
  if (!Array.isArray(body?.games)) throw new Error('Invalid PSXHub response');
  const downloads = [], dlc = new Map();
  for (const game of body.games) {
    const gameTitle = normalize(game.title || body.title);
    const matches = suggest ? ` ${gameTitle} `.includes(` ${query} `) : gameTitle.startsWith(query + ' ');
    if (gameTitle !== query && (exact || !matches)) continue;
    if (!['PS3', 'PS4', 'PS5'].includes(game.console) || !playstationIds.titleId.test(game.gameTitle)) continue;
    const meta = { platform: game.console, region: game.region, title: game.title || body.title, gameCode: game.gameTitle };
    for (const [kind, items] of [['base', game.ps3BasePieces ?? game.ps4BasePieces], ['latest', game.latestVersionPieces]]) {
      downloads.push(...pieces(items).map(piece => ({ ...meta, ...piece, kind, version: kind === 'latest' ? game.latestVersion : undefined })));
    }
    for (const addon of array(game.dlcList)) {
      const links = pieces(addon.pieces);
      const id = links[0]?.filename.match(playstationIds.contentInFilename)?.[1]?.toUpperCase();
      if (!id || !addon.title?.trim()) continue;
      const image = typeof addon.image === 'string' && addon.image.startsWith(origin + '/api/Files/GameImages/') ? addon.image : '';
      dlc.set(`${gameTitle}:${id}`, { ...meta, edition: meta.title, id, title: addon.title, image, links, source, version: addon.latestVersion });
    }
  }
  return { downloads: [...new Map(downloads.map(row => [JSON.stringify([row.title, row.platform, row.region, row.url]), row])).values()], dlc: [...dlc.values()] };
}

module.exports = { lookup };
