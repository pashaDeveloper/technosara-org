const test = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const previews = require('../services/gamePreview.service');
const remote = require('../services/remoteImage.service');

test('game previews are restricted to public game image paths', t => {
  const before = process.env.ARVAN_PUBLIC_BASE_URL;
  process.env.ARVAN_PUBLIC_BASE_URL = 'https://test.arvanstorage.ir';
  t.after(() => {
    if (before === undefined) delete process.env.ARVAN_PUBLIC_BASE_URL;
    else process.env.ARVAN_PUBLIC_BASE_URL = before;
  });
  const url = 'https://test.arvanstorage.ir/game/test/card.png';
  assert.equal(previews.sourceUrl(url), url);
  for (const invalid of [url + '?x', url.replace('test.', 'other.'), url.replace('/game/', '/admin/'),
    url.replace('.png', '.mp4'), 'https://localhost/game/test.png']) assert.equal(previews.sourceUrl(invalid), undefined);
});

test('preview retains aspect ratio and is served from cache after the first request', async t => {
  const buffer = await sharp({ create: { width: 800, height: 400, channels: 3, background: '#345678' } }).png().toBuffer();
  const url = 'https://img.gamebrain.co/games/test-' + Date.now() + '.png';
  const fetcher = t.mock.method(remote, 'download', async () => ({ buffer }));
  const res = { set() { return this; }, type(value) { assert.equal(value, 'image/webp'); return this; }, send(bytes) { this.data = bytes; } };
  await previews.serve({ query: { url } }, res);
  await previews.serve({ query: { url } }, res);
  const meta = await sharp(res.data).metadata();
  assert.deepEqual([meta.width, meta.height], [40, 20]);
  assert.equal(fetcher.mock.callCount(), 1);
  await previews.warm(url, buffer);
  await previews.serve({ query: { url } }, res);
  assert.equal(fetcher.mock.callCount(), 1);
});
