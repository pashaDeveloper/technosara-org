const { test } = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const service = require('../services/automaticMedia.service');
const storage = require('../utils/imageUpload');

const remote = require('../services/remoteImage.service');
const translation = require('../services/translation.service');
async function fixtures(t) {
  const buffer = await sharp({ create: { width: 100, height: 100, channels: 3, background: '#b3478d' } }).png().toBuffer();
  const files = new Map(), calls = [];

  t.mock.method(storage, 'gameMediaProvider', () => 'arvan');
  t.mock.method(remote, 'download', async () => ({ buffer }));
  t.mock.method(translation, 'translatePersian', async text => ({ translation: `ترجمه فارسی ${text}` }));
  t.mock.method(storage, 'createClients', () => ({ arvan: {
    async put(key, body) { calls.push(key); files.set(key, body); return { key, url: `https://fixture.arvanstorage.ir/test/${key}` }; },
    async remove(key) { files.delete(key); },
  } }));
  return { files, calls, buffer };
}
function document(values) { return { ...values, snapshots: [], async save() { this.snapshots.push({ name_en: this.name_en, description_en: this.description_en, icon_url: this.icon_url }); return this; } }; }
test('trophy stores English first, persists Persian separately, and uploads the original icon', async t => {
  const { files, calls, buffer } = await fixtures(t);
  const doc = document({ name: 'Master Hunter', description: 'Win 10 matches', locked_description: 'Keep playing', icon_url: 'https://example.com/trophy.png' });
  await service.enrich(doc, { title: 'Halo Infinite' }, 'trophy');
  assert.equal(doc.name, 'Master Hunter'); assert.equal(doc.name_en, 'Master Hunter'); assert.ok(doc.name_fa.includes('فارسی'));
  assert.equal(doc.description_en, 'Win 10 matches'); assert.ok(doc.description_fa.includes('فارسی'));
  assert.equal(doc.locked_description_en, 'Keep playing'); assert.ok(doc.locked_description_fa);
  assert.equal(doc.snapshots[0].icon_url, 'https://example.com/trophy.png'); assert.equal(doc.snapshots[0].name_en, 'Master Hunter');
  assert.match(doc.icon_url, /game\/halo-infinite\/trophy\/master-hunter\/master-hunter-/);
  assert.deepEqual(files.get(doc.image_storage.arvan.image.key), buffer);
  assert.equal(doc.image_storage.arvan.preview, undefined);
  await service.enrich(doc, { title: 'Halo Infinite' }, 'trophy'); assert.equal(calls.length, 1);
});
test('DLC cover and every screenshot upload automatically in named DLC folders', async t => {
  const { calls } = await fixtures(t);
  const doc = document({ title: 'Phantom Liberty', description: 'Expansion story', short_description: 'An expansion', image: 'https://example.com/cover.png', screenshots: ['https://example.com/shot.png'] });
  await service.enrich(doc, { title: 'Cyberpunk 2077' }, 'dlc');
  assert.equal(doc.title_en, 'Phantom Liberty'); assert.ok(doc.title_fa); assert.equal(doc.description_en, 'Expansion story'); assert.ok(doc.description_fa);
  assert.match(doc.image, /game\/cyberpunk-2077\/dlc\/phantom-liberty\/phantom-liberty-/);
  assert.match(doc.screenshots[0], /dlc\/phantom-liberty\/screenshot-phantom-liberty-/);
  assert.equal(calls.length, 2);
  doc.description = 'Manual editorial description';
  await service.enrich(doc, { title: 'Cyberpunk 2077' }, 'dlc'); assert.equal(calls.length, 2); assert.equal(doc.description, 'Manual editorial description');
});
test('DLC retains original text when translation repeats a name or fails', async t => {
  const { completion } = require('../services/importCompletion');
  const title = 'UFC® 6 - Fighter Pass: UFC Legends';
  t.mock.method(translation, 'translatePersian', async text => {
    if (text === title) return { translation: text };
    throw new Error('Translator unavailable');
  });
  const doc = document({ title, description: 'Original fighter pass description' });
  await service.enrich(doc, {}, 'dlc');
  assert.equal(doc.title_en, title);
  assert.equal(doc.description, 'Original fighter pass description');
  assert.ok(!doc.title_fa && !doc.description_fa);
  assert.deepEqual(doc.import_errors, []);
  assert.deepEqual(completion(doc, 'dlc'), { registered: true, translated: false, uploaded: true, complete: true });
  doc.import_errors = ['translation:title'];
  assert.equal(completion(doc, 'dlc').complete, true);
  doc.import_errors.push('image');
  assert.equal(completion(doc, 'dlc').complete, false);
});

test('translation failure preserves English and successful cloud images for retry', async t => {
  const { calls } = await fixtures(t);
  t.mock.method(translation, 'translatePersian', async () => { throw new Error('Translator unavailable'); });
  const doc = document({ name: 'Unique Retry Trophy', description: 'English preserved', icon_url: 'https://example.com/icon.png' });
  await assert.rejects(service.enrich(doc, { title: 'Game' }, 'trophy'), { status: 502 });
  assert.equal(doc.description_en, 'English preserved'); assert.ok(doc.import_errors.includes('translation:description'));
  assert.match(doc.icon_url, /fixture.arvanstorage.ir/);
  translation.translatePersian.mock.mockImplementation(async () => ({ translation: 'فارسی' }));
  await service.enrich(doc, { title: 'Game' }, 'trophy'); assert.equal(calls.length, 1); assert.equal(doc.description_fa, 'فارسی'); assert.deepEqual(doc.import_errors, []);
});
test('retry keeps the literal Tekken trophy name without calling translation', async t => {
  const translate = t.mock.method(translation, 'translatePersian', async () => { throw Error('unexpected translation'); });
  const doc = document({ name: '...', name_en: '...', name_fa: '', import_errors: ['translation:name'] });
  await service.enrich(doc, { title: 'TEKKEN 8' }, 'trophy');
  assert.equal(translate.mock.callCount(), 0);
  assert.equal(doc.name_fa, '...');
  assert.deepEqual(doc.import_errors, []);
  assert.equal(require('../services/importCompletion').completion(doc, 'trophy').complete, true);
});
test('import explains untranslated names and failed icon downloads without losing retry codes', async t => {
  t.mock.method(translation, 'translatePersian', async text => ({ translation: text }));
  t.mock.method(remote, 'download', async () => { throw Object.assign(new Error('HTTP 403'), { status: 400 }); });
  const doc = document({ name: 'ABACABB', icon_url: 'https://example.com/icon.png' });
  await assert.rejects(service.enrich(doc, { title: 'Game' }, 'trophy'), { status: 502, message: /ترجمهٔ نام تروفی.*حروف فارسی.*تصویر تروفی.*HTTP 403/ });
  assert.deepEqual(doc.import_errors, ['translation:name', 'image']);
});
test('database failure removes new cloud copies without dropping original URL', async t => {
  const { files } = await fixtures(t);
  const doc = { icon_url: 'https://example.com/original.png', async save() { throw new Error('Database failed'); } };
  await assert.rejects(service.saveImage(doc, { title: 'Game' }, 'trophy', 'Named Trophy', 'icon_url', 'source_icon_url'));
  assert.equal(files.size, 0); assert.equal(doc.icon_url, 'https://example.com/original.png');
});
test('Xbox trophy icons can exceed the standard download and compression limit', async t => {
  const { calls } = await fixtures(t);
  const png = await sharp({ create: { width: 32, height: 32, channels: 3, background: 'white' } }).png().toBuffer();
  const buffer = Buffer.alloc(6 * 1024 * 1024);
  png.copy(buffer);
  remote.download.mock.mockImplementation(async (_url, _redirects, maxBytes = 5 * 1024 * 1024) => {
    if (buffer.length > maxBytes) throw new Error('Download limit exceeded');
    return { buffer };
  });
  const game = { title: 'Far Cry 5' };
  const xbox = document({ icon_url: 'https://images-eds-ssl.xboxlive.com/image?url=icon' });
  await service.saveImage(xbox, game, 'trophy', 'Xbox Trophy', 'icon_url', 'source_icon_url');
  const other = document({ icon_url: 'https://example.com/icon.png' });
  await assert.rejects(service.saveImage(other, game, 'trophy', 'Other Trophy', 'icon_url', 'source_icon_url'), /Download limit exceeded/);
  assert.equal(calls.length, 1);
});
