const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const sharp = require('sharp');
const remote = require('./remoteImage.service');

const directory = path.resolve(__dirname, '../.cache/game-previews');
const pending = new Map();
const waiting = [];
let active = 0;
async function generateMissing(url) {
  if (active >= 4) await new Promise(resolve => waiting.push(resolve));
  active++;
  try {
    const { buffer } = await remote.download(url, 3, 20 * 1024 * 1024);
    return await generate(url, buffer);
  } finally {
    active--;
    waiting.shift()?.();
  }
}

function sourceUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) return;
  try {
    const base = process.env.ARVAN_PUBLIC_BASE_URL && new URL(process.env.ARVAN_PUBLIC_BASE_URL);
    const url = new URL(value);
    const allowed = (base && url.origin === base.origin &&
      url.pathname.startsWith(base.pathname.replace(/\/$/, '') + '/game/')) ||
      (url.origin === 'https://img.gamebrain.co' && url.pathname.startsWith('/games/'));
    if (allowed && url.protocol === 'https:' && !url.username && !url.password &&
        !url.search && !url.hash &&
        /\.(?:webp|gif|png|jpe?g)$/i.test(url.pathname) && !/%(?:2e|2f|5c)/i.test(url.pathname)) return url.href;
  } catch {}
}

function fileFor(url) {
  return path.join(directory, createHash('sha256').update(url).digest('hex') + '.webp');
}

async function generate(url, buffer) {
  const preview = await sharp(buffer, { limitInputPixels: 25000000 }).rotate()
    .resize(40, 40, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 35 }).toBuffer();
  const file = fileFor(url);
  try {
    await fs.mkdir(directory, { recursive: true });
    const temp = file + '.' + process.pid + '.tmp';
    await fs.writeFile(temp, preview);
    await fs.rename(temp, file);
  } catch { /* Read-only deployments can still serve the generated preview. */ }
  return preview;
}

async function warm(value, buffer) {
  const url = sourceUrl(value);
  if (url) await generate(url, buffer).catch(() => {});
}

async function read(url) {
  try { return await fs.readFile(fileFor(url)); } catch {}
  if (pending.has(url)) return pending.get(url);
  if (pending.size >= 64) return;
  const task = generateMissing(url).finally(() => pending.delete(url));
  pending.set(url, task);
  return task;
}

async function serve(req, res) {
  const url = sourceUrl(req.query.url);
  if (!url) return res.sendStatus(400);
  const bytes = await read(url).catch(() => null);
  if (!bytes) return res.sendStatus(503);
  res.set('Cache-Control', 'public, max-age=604800').type('image/webp').send(bytes);
}

module.exports = { warm, serve, sourceUrl };
