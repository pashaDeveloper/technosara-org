const test = require('node:test');
const assert = require('node:assert/strict');
const { findChapters } = require('../services/storyWiki.service');
const { writeDescriptions } = require('../services/storyGenerator.service');
const { enrich } = require('../services/storyDetails.service');
const { imageSource } = require('../services/gameMissionImages.service');

test('missing guide image falls back to a game wiki and preserves the existing translation', async () => {
  const imageUrl = 'https://static.wikia.nocookie.net/farcry/images/a/ab/Island.jpg';
  const result = await enrich({ title: 'Island', sourcePage: 'island', description: 'متن فارسی' },
    { title: 'Far Cry 5', section: 'missions', provider: 'powerpyx' }, async url => {
      if (new URL(url).searchParams.get('prop') !== 'pageimages') return new Response('', { status: 404 });
      return Response.json({ query: { pages: [
        { original: { source: 'https://example.org/other.jpg', width: 900, height: 600 } },
        { original: { source: imageUrl, width: 640, height: 480 } },
      ] } });
    });
  assert.deepEqual(result, { imageUrl });
});

test('lazy images in the infobox survive an inconclusive model choice', async () => {
  const imageUrl = 'https://static.wikia.nocookie.net/farcry/images/a/ab/Island.jpg';
  const row = { title: 'First landing', description: 'متن فارسی' };
  const game = { title: 'Far Cry 5', section: 'missions', rows: [row] };
  const evidence = {};
  const patch = await enrich(row, game, async () => Response.json({ parse: {
    text: '<div class="pi-image"><img data-src="data:image/gif;base64,AA" data-original="' +
      imageUrl + '"><img src="' + imageUrl.replace('Island', 'Second') + '"></div>',
  } }), evidence);
  assert.equal(evidence.images.length, 2);
  await writeDescriptions(game, [patch], undefined, async () => ({ 0: { image: 'none' } }), [evidence]);
  assert.equal(patch.imageUrl, imageUrl);
});

test('a new game can supply its own chapters and images without a game-specific rule', async () => {
  const title = 'August Sky';
  const listPage = 'Category:August Sky chapters';
  const imageUrl = 'https://static.wikia.nocookie.net/augustsky/images/a/a0/Island.jpg';
  const request = async address => {
    const url = new URL(address);
    assert.equal(url.origin, 'https://augustsky.fandom.com');
    const params = url.searchParams;
    if (params.get('action') === 'parse') {
      assert.equal(params.get('page'), 'Chapter_2');
      return Response.json({ parse: { text: '<div class="pi-image"><img src="' + imageUrl + '"></div>' } });
    }
    if (params.get('prop') === 'categoryinfo') {
      assert.ok(params.get('titles').split('|').includes(listPage));
      return Response.json({ query: { pages: [{ title: listPage, categoryinfo: { pages: 2 } }] } });
    }
    assert.equal(params.get('cmtitle'), listPage);
    if (!params.has('cmcontinue')) return Response.json({
      query: { categorymembers: [{ title: 'Chapter 10' }] }, continue: { cmcontinue: 'next' },
    });
    return Response.json({ query: { categorymembers: [{ title: 'Chapter 2' }, { title: 'Chapter 10' }] } });
  };
  const result = await findChapters(title, request);
  assert.deepEqual(result.rows.map(row => row.title), ['Chapter 2', 'Chapter 10']);
  const context = { title, section: 'missions', provider: result.missionSource.provider };
  assert.deepEqual(await enrich(result.rows[0], context, request), { imageUrl });
  assert.ok(imageSource(imageUrl));
  assert.equal(imageSource(imageUrl.replace('nocookie.net', 'nocookie.net.example.org')), null);
});

test('local choices refer only to supplied images and use the retrieved source', async () => {
  const context = { title: 'Example', section: 'protagonists', rows: [
    { name: 'Max' }, { name: 'Taylor', description_fa: 'دستی' }, { name: 'Alex' },
  ] };
  const patches = [{}, {}, {}];
  const images = ['https://example.org/a.png', 'https://example.org/b.png'];
  await writeDescriptions(context, patches, undefined, async job => {
    assert.equal(job.items[0].source, 'Max is a pilot.');
    assert.equal(job.items.some(item => item.id === '1'), false);
    return { 0: { image: '1', summary: 'مکس خلبان گروه است.' }, 2: { image: 'https://other.invalid/image' } };
  }, [{ images, source: 'Max is a pilot.' }, { images: [...images, 'https://example.org/Taylor.png'] }, { images }]);
  assert.deepEqual(patches[0], { imageUrl: images[1], description_fa: 'مکس خلبان گروه است.', generated: true });
  assert.deepEqual(patches[1], { imageUrl: 'https://example.org/Taylor.png' });
  assert.deepEqual(patches[2], {});
});
