const sharp = require('sharp');
const remote = require('../services/remoteImage.service');

async function isPortrait(buffer) {
  const { width, height, orientation } = await sharp(buffer).metadata();
  const rotated = orientation >= 5 && orientation <= 8;
  return rotated ? width > height : height > width;
}

async function filterScreenshots(urls, existing = []) {
  if (!Array.isArray(urls)) return urls;
  const previous = new Set(existing);
  const accepted = new Map();
  const pending = [...new Set(urls.filter(url => typeof url === 'string' && url && !previous.has(url)))];
  let index = 0;
  await Promise.all(Array.from({ length: Math.min(4, pending.length) }, async () => {
    while (index < pending.length) {
      const url = pending[index++];
      try {
        const { buffer } = await remote.download(url);
        accepted.set(url, !await isPortrait(buffer));
      } catch {
        accepted.set(url, false);
      }
    }
  }));
  return urls.filter(url => previous.has(url) || accepted.get(url));
}

async function screenshotSample(url) {
  try {
    const { buffer } = await remote.download(url);
    const image = sharp(buffer, { limitInputPixels: 40000000 }).rotate();
    const { width, height, orientation } = await image.metadata();
    const ratio = orientation >= 5 && orientation <= 8 ? height / width : width / height;
    const pixels = await image.resize(64, 36, { fit: 'fill' }).flatten()
      .toColourspace('srgb').raw().toBuffer();
    return { ratio, pixels: pixels.toString('base64') };
  } catch {
    return null;
  }
}

module.exports = { isPortrait, filterScreenshots, screenshotSample };
