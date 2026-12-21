const { createHash } = require('node:crypto');
const imageUpload = require('../utils/imageUpload');

const { fandomImage } = require('../utils/gameCharacterImageSources');

function imageSource(value) {
  if (typeof value !== 'string' || value.length > 2000) return null;
  const url = URL.canParse(value) && new URL(value);
  if (!url || url.username || url.password) return null;
  if (url.origin === 'https://static.wikia.nocookie.net') {
    return fandomImage(value);
  }
  if (url.origin === 'https://www.powerpyx.com' && url.pathname.startsWith('/wp-content/uploads/')) {
    return { url };
  }
  if (url.origin === 'https://www.gamepressure.com' && /^\/[a-z0-9-]+\/gfx\/word\/[\w-]+\.(?:jpe?g|png|webp)$/i.test(url.pathname)) {
    return { url };
  }
  if (url.origin === 'https://outlawdb.com' && /^\/i\/1920\/img\/rdr2\/mission\/[a-z0-9-]+\/1\.webp$/.test(url.pathname)) {
    return { url };
  }
  return null;
}

async function download({ url, headers }, maxBytes = 5 * 1024 * 1024) {
  const signal = AbortSignal.timeout(10000);
  try {
    return await fetchImage(url, headers, maxBytes, signal);
  } catch (error) {
    if (signal.aborted || error.status === 413 || !fandomImage(url.href) || !url.pathname.includes('/revision/')) throw error;
    const original = new URL(url);
    original.pathname = original.pathname.split('/revision/')[0];
    original.search = '';
    if (!fandomImage(original.href)) throw error;
    return fetchImage(original, headers, maxBytes, signal);
  }
}

async function fetchImage(url, headers, maxBytes, signal) {
  const response = await fetch(url, { headers, redirect: 'error', signal });
  const type = response.headers.get('content-type')?.split(';')[0];
  if (!response.ok || !response.body || !/^image\/(?:webp|png|jpeg|gif|avif)$/i.test(type || '')) {
    await response.body?.cancel();
    throw new Error('Invalid image response');
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > maxBytes) throw Object.assign(new Error('Image exceeds the download limit'), { status: 413 });
    chunks.push(chunk);
  }
  return { buffer: Buffer.concat(chunks), type };
}

async function storeMissionImages(gameId, missions) {
  if (!Array.isArray(missions)) return missions;
  let cloudinary;
  const uploads = new Map();
  async function store(mission) {
    const source = imageSource(mission?.imageUrl);
    if (!source) return mission;
    const sourceUrl = source.url.href;
    if (!uploads.has(sourceUrl)) {
      uploads.set(sourceUrl, (async () => {
        try {
          cloudinary ||= imageUpload.createClients('cloudinary').cloudinary;
          const { buffer, type } = await download(source);
          const hash = createHash('sha256').update(buffer).digest('hex');
          const { url } = await cloudinary.put(`games/story-missions/${gameId}/${hash}`, buffer, type);
          return url;
        } catch {
          // Keep the approved source URL so a later save can retry this image.
          return null;
        }
      })());
    }
    const storedUrl = await uploads.get(sourceUrl);
    return storedUrl ? { ...mission, imageUrl: storedUrl } : mission;
  }
  const result = [];
  for (let index = 0; index < missions.length; index += 5) {
    result.push(...await Promise.all(missions.slice(index, index + 5).map(store)));
  }
  return result;
}

module.exports = { storeMissionImages, download, imageSource };
