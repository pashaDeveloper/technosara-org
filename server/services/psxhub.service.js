const origin = 'https://psxhub.ir';
const normalize = value => String(value || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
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

async function lookup(title, fetcher = fetch) {
  const name = typeof title === 'string' ? title.trim() : '';
  if (!name || name.length > 200 || !normalize(name)) return { downloads: [], dlc: [] };
  const source = `${origin}/api/Game/GetGameGroupWithPieces/${encodeURIComponent(name)}`;
  const response = await fetcher(source, { redirect: 'error', signal: AbortSignal.timeout(10000) });
  if (response.status === 404 || response.status === 204) return { downloads: [], dlc: [] };
  if (!response.ok) throw new Error('PSXHub unavailable');
  const body = await response.json();
  if (!Array.isArray(body?.games)) throw new Error('Invalid PSXHub response');
  const downloads = [], dlc = new Map();
  for (const game of body.games) {
    const gameTitle = normalize(game.title || body.title);
    const query = normalize(name);
    if (gameTitle !== query && !gameTitle.startsWith(query + ' ')) continue;
    if (!['PS4', 'PS5'].includes(game.console) || !/^(?:CUSA|PPSA)\d{5}$/.test(game.gameTitle)) continue;
    const meta = { platform: game.console, region: game.region, title: game.title || body.title, gameCode: game.gameTitle };
    for (const [kind, items] of [['base', game.ps4BasePieces], ['latest', game.latestVersionPieces]]) {
      downloads.push(...pieces(items).map(piece => ({ ...meta, ...piece, kind, version: kind === 'latest' ? game.latestVersion : undefined })));
    }
    for (const addon of array(game.dlcList)) {
      const links = pieces(addon.pieces);
      const id = links[0]?.filename.match(/^([A-Z]{2}\d{4}-(?:CUSA|PPSA)\d{5}_\d{2}-[A-Z0-9]{16})(?:[._-]|$)/i)?.[1]?.toUpperCase();
      if (!id || !addon.title?.trim()) continue;
      const image = typeof addon.image === 'string' && addon.image.startsWith(origin + '/api/Files/GameImages/') ? addon.image : '';
      dlc.set(id, { ...meta, id, title: addon.title, image, links, source, version: addon.latestVersion });
    }
  }
  return { downloads: [...new Map(downloads.map(row => [row.platform + row.region + row.url, row])).values()], dlc: [...dlc.values()] };
}

module.exports = { lookup };
