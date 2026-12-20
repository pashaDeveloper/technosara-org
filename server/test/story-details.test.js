const test = require('node:test');
const assert = require('node:assert/strict');
const { enrich, handler } = require('../services/storyDetails.service');
const { imageSource } = require('../services/gameMissionImages.service');
const { characterImageSource } = require('../utils/gameCharacterImageSources');
const translated = () => Response.json([{ translations: [{ to: 'fa', text: 'این یک توضیح فارسی است.' }] }]);

test('guide details include a supported screenshot and Persian instructions', async () => {
  const imageUrl = 'https://www.gamepressure.com/dyinglight/gfx/word/123.jpg';
  const details = await enrich({ title: 'Awakening', sourcePage: '/dyinglight/1-awakening/z123' },
    { section: 'missions', provider: 'gamepressure' }, async url => {
      if (new URL(url).hostname === 'edge.microsoft.com') return translated();
      return new Response('<div class="p-word"><img src="https://example.com/image.jpg"><img src="/dyinglight/gfx/word/123.jpg"><p>Leave the first room and speak to the guard.</p></div>');
    });
  assert.deepEqual(details, { imageUrl, description: 'این یک توضیح فارسی است.' });
  assert.ok(imageSource(imageUrl));
  assert.equal(imageSource('https://www.gamepressure.com/logos/a.jpg'), null);
});

test('image is retained when translation fails and an existing Persian description is preserved', async () => {
  const imageUrl = 'https://static.wikia.nocookie.net/dyinglight/images/8/82/Kylecrane.jpg';
  const request = async url => {
    if (new URL(url).hostname === 'edge.microsoft.com') throw Error('offline');
    return Response.json({ parse: { text: '<div class="mw-parser-output"><div class="pi-image"><img src="' +
      imageUrl + '"></div><p>Kyle Crane is a character from the Dying Light game.</p></div>' } });
  };
  const game = { title: 'Dying Light', section: 'protagonists' };
  assert.ok(characterImageSource(imageUrl));
  assert.deepEqual(await enrich({ name: 'Kyle Crane' }, game, request), { imageUrl });
  assert.deepEqual(await enrich({ name: 'Kyle Crane', description_fa: 'توضیح قبلی' }, game, request), { imageUrl });
});

test('reject arbitrary guide addresses and excessive batch sizes', async () => {
  const row = { title: 'Test', sourcePage: 'https://example.com/something' };
  let called = false;
  assert.deepEqual(await enrich(row, { section: 'missions', provider: 'powerpyx' }, () => { called = true; }), {});
  assert.equal(called, false);
  const result = await handler({ body: { section: 'missions', title: 'Test', rows: Array(5).fill(row) } },
    { sendStatus: code => code }, assert.fail);
  assert.equal(result, 400);
});

test('translations work without an image provider', async () => {
  const patch = await enrich({ name: 'Kira', description: 'Kira helps the player.' },
    { title: 'Unknown', section: 'protagonists' }, translated);
  assert.equal(patch.description_fa, 'این یک توضیح فارسی است.');
});

test('PowerPyx objectives stay ordered, preserve repeated goals and keep the original picture', async () => {
  const request = async (url, options) => {
    if (new URL(url).hostname === 'edge.microsoft.com') {
      assert.deepEqual(JSON.parse(options.body), ['1. Leave\n2. Return\n3. Leave']);
      return translated();
    }
    return new Response('<div class="entry-content"><p><b>Objectives:</b></p>' +
      '<ul><li>Leave</li><li>Return</li><li>Leave</li></ul><img src="https://www.powerpyx.com/wp-content/uploads/other.jpg"></div>');
  };
  const row = { title: 'Chapter 1', sourcePage: 'game-chapter-1', imageUrl: 'original' };
  const context = { section: 'missions', provider: 'powerpyx' };
  const patch = await enrich(row, context, request);
  assert.match(patch.description, /\n/);
  assert.equal(patch.imageUrl, undefined);
  assert.deepEqual(await enrich({ ...row, description: patch.description }, context, request), {});
});
