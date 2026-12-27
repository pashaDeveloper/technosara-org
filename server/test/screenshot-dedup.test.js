const sharp = require('sharp');
const test = require('node:test');
const assert = require('node:assert/strict');
const { screenshotSample } = require('../utils/gameScreenshots');

test('gallery preserves first copy, distinct images and unavailable URLs', async t => {
  const { uniqueScreenshots } = await import('../../dashboard/src/pages/games/uniqueScreenshots.mjs');
  const source = sharp(Buffer.from('<svg width="640" height="360"><rect width="640" height="360" fill="navy"/><circle cx="200" cy="150" r="95" fill="orange"/></svg>'));
  const images = {
    first: await source.clone().png().toBuffer(),
    resized: await source.clone().resize(320).webp({ quality: 90 }).toBuffer(),
    other: await source.clone().flop().png().toBuffer(),
  };
  t.mock.method(require('../services/remoteImage.service'), 'download', async url => {
    if (!images[url]) throw Error('unavailable');
    return { buffer: images[url] };
  });
  const urls = ['first', 'other', 'first', 'resized', 'missing', ''];
  const samples = new Map(await Promise.all(urls.map(async url => [url, await screenshotSample(url)])));
  assert.ok(samples.get('other'));
  assert.deepEqual(uniqueScreenshots(urls.map(url => ({ url })), samples).map(row => row.url),
    ['first', 'other', 'missing', '']);
});
