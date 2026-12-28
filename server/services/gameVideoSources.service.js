const steam = require('./steamDlc.service');
const gamebrain = require('./gamebrain.service');
const { read: readStoreMedia } = require('./gameMedia.service');
const { productUrl, selectTitle, suggestTitles } = require('./storeDescriptions.service');

const videoKey = require('../utils/gameVideoKey');
const { steamStreamUrl } = require('./steamVideoDownload.service');
const compactTitle = value => String(value || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const videoKind = label => /\bgame[ _-]?play\b|\bwalkthrough\b|\bplaythrough\b|\bgameplay(?:reveal|trailer|demo|footage)\b/i.test(label) ? 'gameplay'
  : /\btrailer\b|\bteaser\b|\b(?:launch|reveal|cinematic|announce(?:ment)?)\b/i.test(label) ? 'trailer' : null;
const publisherVideos = new Map([
  ['farcry6', [
    { id: 'SvdjtwJNrOo', title: 'Far Cry 6 Worldwide Gameplay Reveal', provider: 'Ubisoft', kind: 'gameplay' },
    { id: 'AgO8WbvZm_4', title: 'Far Cry 6 Official Story Trailer', provider: 'Ubisoft', kind: 'trailer' },
  ]],
]);

function candidate(value, title, provider, kind, cover) {
  const input = typeof value === 'string' ? value : value?.url;
  let url;
  try { url = new URL(input); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  const key = videoKey(url);
  let thumbnail;
  const image = cover || value?.thumbnail_url || value?.thumbnail;
  try {
    const source = new URL(typeof image === 'string' ? image : image?.url);
    if (source.protocol === 'https:' && !source.username && !source.password && !source.port) thumbnail = source.href;
  } catch {}
  if (!thumbnail && key.startsWith('youtube:')) thumbnail = `https://i.ytimg.com/vi/${key.slice(8)}/hqdefault.jpg`;
  return { url: url.href, key, title, provider, kind, thumbnail, steamStream: Boolean(steamStreamUrl(url)),
    direct: /\.(mp4|m4v|webm|ogg|ogv|mov)$/i.test(url.pathname) };
}

async function read({ kind, uploadOnly = false, title, gamebrain_id, selected_store, store_urls = [], exclude_urls = [] }) {
  if (!['gameplay', 'trailer'].includes(kind) || typeof title !== 'string' || !title.trim() || title.length > 200 ||
      !Array.isArray(store_urls) || store_urls.length > 100 || !Array.isArray(exclude_urls) || exclude_urls.length > 250) {
    throw Object.assign(new Error('Invalid video lookup'), { status: 400 });
  }

  if (selected_store !== undefined) {
    if (!['steam', 'xbox', 'sony'].includes(selected_store) || store_urls.length !== 1) {
      throw Object.assign(new Error('Invalid video source'), { status: 400 });
    }
    productUrl(selected_store, store_urls[0]);
  }

  const finish = videos => uniqueVideos(videos.filter(video =>
    !uploadOnly || video.direct || video.steamStream), kind, exclude_urls);

  const source = async () => {
    if (!/^\d{1,15}$/.test(String(gamebrain_id))) return [];
    const data = await gamebrain.details(String(gamebrain_id));
    const rows = Array.isArray(data.videos) ? data.videos : [];
    return [
      candidate(data.gameplay, null, 'GameBrain', 'gameplay'),
      candidate(data.trailer, null, 'GameBrain', 'trailer'),
      ...rows.flatMap(row => {
        const label = [row?.type, row?.title, row?.name].filter(Boolean).join(' ');
        const type = videoKind(label) || videoKind(String(row?.url || row).split('?')[0].replace(/_/g, ' '));
        return type ? [candidate(row, row.title || row.name, 'GameBrain', type)] : [];
      }),
      candidate(data.micro_trailer, 'Micro trailer', 'GameBrain', 'trailer'),
    ].filter(Boolean);
  };

  const storefront = async () => {
    const ids = [...new Set(store_urls.map(steam.steamId).filter(Boolean))];
    if (!ids.length) {
      const result = await steam.read(`storesearch/?term=${encodeURIComponent(title.trim())}`);
      const options = (result.items || []).map(row => ({ title: row.name, url: `https://store.steampowered.com/app/${row.id}/` }));
      const exact = options.filter(row => compactTitle(row.title) === compactTitle(title));
      ids.push(steam.steamId(selectTitle(exact.length === 1 ? exact : options, exact.length === 1 ? exact[0].title : title).url));
    }
    if (ids.length !== 1 || !ids[0]) return [];
    const product = await steam.details(ids[0]);
    if (product.type !== 'game') return [];
    return (product.movies || []).map(row => candidate(
      row.mp4?.max || row.mp4?.['480'] || row.webm?.max || row.webm?.['480'] || row.hls_h264 || row.dash_h264,
      row.name, 'Steam', videoKind(row.name) || 'trailer', row.thumbnail || product.screenshots?.[0]?.path_full,
    )).filter(Boolean);
  };

  const stores = ['xbox', 'sony'].flatMap(provider => {
    const urls = [...new Set(store_urls)].filter(value => {
      try { productUrl(provider, value); return true; } catch { return false; }
    });
    return urls.slice(0, 3).map(url => ({ provider, url }));
  });
  const consoleVideos = async ({ provider, url }) => {
    const { videos } = await readStoreMedia({ provider, url, media: 'video' });
    return videos.flatMap(row => {
      const label = [row.role, row.title].filter(Boolean).join(' ');
      const category = videoKind(label) || videoKind(String(row.url).split('?')[0].replace(/_/g, ' '));
      return category ? [candidate(row.url, row.title, provider === 'sony' ? 'PlayStation' : 'Xbox', category, row.thumbnail)].filter(Boolean) : [];
    });
  };
  const discoverConsoles = async () => {
    const missing = ['xbox', 'sony'].filter(provider => !stores.some(store => store.provider === provider));
    if (!missing.length) return [];
    const matches = await suggestTitles(title);
    const selected = missing.flatMap(provider => {
      const exact = matches.filter(row => row.provider === provider && compactTitle(row.title) === compactTitle(title));
      return exact.slice(0, 2);
    });
    const results = await Promise.allSettled(selected.map(consoleVideos));
    return results.flatMap(result => result.status === 'fulfilled' ? result.value : []);
  };
  const youtube = async () => {
    const key = process.env.YOUTUBE_API_KEY?.trim();
    if (!key) return [];
    const url = new URL('https://youtube.googleapis.com/youtube/v3/search');
    url.search = new URLSearchParams({ part: 'snippet', type: 'video', maxResults: '12', videoEmbeddable: 'true',
      safeSearch: 'strict', q: `${title} ${kind === 'trailer' ? 'official trailer' : 'gameplay'}` });
    const response = await fetch(url, { signal: AbortSignal.timeout(8000), redirect: 'error', headers: { 'X-Goog-Api-Key': key } });
    if (!response.ok) return [];
    const { items } = await response.json();
    return (items || []).flatMap(row => {
      const id = row.id?.videoId;
      const name = row.snippet?.title;
      if (!/^[\w-]{11}$/.test(id || '') || videoKind(name) !== kind || !compactTitle(name).includes(compactTitle(title))) return [];
      return [candidate(`https://www.youtube.com/watch?v=${id}`, name, 'YouTube', kind, row.snippet?.thumbnails?.high?.url)].filter(Boolean);
    });
  };
  if (selected_store) {
    const videos = selected_store === 'steam' ? await storefront()
      : await consoleVideos({ provider: selected_store, url: store_urls[0] });
    return finish(videos);
  }
  const results = await Promise.allSettled([...stores.map(consoleVideos), discoverConsoles(), source(), storefront(), uploadOnly ? [] : youtube()]);
  const official = (publisherVideos.get(compactTitle(title)) || []).map(row =>
    candidate(`https://www.youtube.com/watch?v=${row.id}`, row.title, row.provider, row.kind));
  const videos = [...official, ...results.flatMap(result => result.status === 'fulfilled' ? result.value : [])];
  return finish(videos);
}

function uniqueVideos(videos, kind, exclude_urls) {
  const unique = new Map();
  for (const video of videos) {
    const previous = unique.get(video.key);
    if (!previous || (video.kind === 'gameplay' && previous.kind !== 'gameplay') ||
        (video.kind === previous.kind && video.direct && !previous.direct)) {
      unique.set(video.key, { ...video, thumbnail: video.thumbnail || previous?.thumbnail });
    } else if (!previous.thumbnail && video.thumbnail) {
      previous.thumbnail = video.thumbnail;
    }
  }
  const excluded = new Set(exclude_urls.map(url => candidate(url)?.key).filter(Boolean));
  return [...unique.values()].filter(video => video.kind === kind && !excluded.has(video.key));
}

module.exports = { read };
