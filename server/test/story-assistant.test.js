const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('cheerio');
const assistant = require('../services/storyAssistant.service');
const Game = require('../models/game.model');
const Characters = require('../models/gameProtagonists.model');
const request = html => async () => new Response(html);
const identify = headings => headings.map(() => true);

test('alternative guide only uses main quests, ignores maps and merges split chapters', async () => {
  const html = `<h1>Dying Light Game Guide</h1><ul>
    <li><div><a class="msg-head-link">Main quests - The Slums</a></div>
      <ul><li><a href="/dyinglight/map-slums/a">Map</a></li>
      <li><a href="/dyinglight/a">1: Awakening</a></li>
      <li><a href="/dyinglight/b">1: Awakening - part 2</a></li></ul></li>
    <li><div><a class="msg-head-link">Side quests</a></div>
      <ul><li><a href="/dyinglight/c">Other</a></li></ul></li></ul>`;
  const result = await assistant.pressureMissions('Dying Light', request(html), identify);
  assert.deepEqual(result.rows.map(row => row.title), ['Awakening']);
  assert.equal(await assistant.pressureMissions('Dying Light 2', request(html), identify), undefined);
});

test('missions come from the matching game, preserve order and exclude side quests and external links', async () => {
  const html = `<h1>Test Game Walkthrough</h1><div class="entry-content"><h2>Main Quests</h2>
    <ol><li><a href="/first/">First</a></li><li><a href="/first/">Repeat</a></li>
    <li><a href="https://other.example/test/">Wrong</a></li><li><a href="/last/">Last</a></li></ol>
    <h2>Side Quests</h2><ul><li><a href="/hidden/">Extra</a></li></ul></div>`;
  const result = await assistant.collect('Test Game', 'missions', request(html), identify);
  assert.deepEqual(result.rows.map(row => [row.title, row.order]), [['First', 1], ['Last', 2]]);
  assert.equal(result.missionSource.listPage, 'test-game-walkthrough');
  assert.equal(await assistant.collect('Test Game 2', 'missions', request(html), identify), undefined);
});

test('character list respects the classifier and ignores citations and duplicate entries', async () => {
  const html = `<h1>Test Game</h1><div class="mw-parser-output"><p>A video game</p>
    <h2>Characters</h2><ul><li>James Bond<sup>a</sup></li><li>James Bond</li></ul>
    <h2>Staff</h2><ul><li>James Smith</li></ul></div>`;
  const { rows } = await assistant.collect('Test Game', 'protagonists', request(html),
    headings => headings.map(name => name === 'Characters'));
  assert.deepEqual(rows.map(row => row.name), ['James Bond']);
  assert.equal(new Characters({ protagonists: rows }).validateSync(['protagonists']), undefined);
});

test('recognition joins split tokens and keeps only names present in plot text', async () => {
  const html = '<div class="mw-parser-output"><h2>Plot</h2><p>Kyle Crane runs.</p><h2>Development</h2><p>Director</p></div>';
  const rows = await assistant.storyNames(load(html), async part => {
    assert.doesNotMatch(part, /Director/);
    return ['Kyle', 'Cra', '##ne', 'Absent'].map((word, i) => ({
      index: i, word, score: 0.99, entity: i === 0 || i === 3 ? 'B-PER' : 'I-PER',
    }));
  });
  assert.deepEqual(rows.map(row => row.name), ['Kyle Crane']);
});

test('concurrent edits are preserved when applying suggestions', async t => {
  const id = 'a'.repeat(24);
  const res = { status(code) { this.code = code; return this; }, json() {} };
  t.mock.method(Game, 'updateOne', async filter => {
    assert.deepEqual(filter['missions.0'], { $exists: false });
    return { matchedCount: 0 };
  });
  t.mock.method(Game.collection, 'findOne', async () => ({}));
  t.mock.method(Characters, 'updateOne', async (filter, update, options) => {
    assert.deepEqual(filter['protagonists.0'], { $exists: false });
    assert.equal(options.upsert, true);
    throw Object.assign(new Error('duplicate key'), { code: 11000 });
  });
  for (const section of ['missions', 'protagonists']) {
    res.code = 0;
    await assistant.apply({ params: { id }, body: { section, title: 'Game', rows: [{ title: 'A', name: 'B' }] } }, res, assert.fail);
    assert.equal(res.code, 409);
  }
});

test('chapter guides support Chapter Select and unheaded lists, excluding extras', async () => {
  for (const heading of ['<h2>Chapter Select</h2>', '']) {
    const html = '<h1>Test Game Walkthrough - All Chapters</h1><div class="entry-content">' + heading +
      '<ol><li><a href="/test-game-chapter-1/">First</a></li><li><a href="/test-game-chapter-2/">Second</a></li></ol>' +
      '<h2>Side Quests</h2><ul><li><a href="/test-game-chapter-3-extra/">Extra</a></li></ul></div>';
    const result = await assistant.collect('Test Game', 'missions', async url =>
      url.endsWith('-all-chapters/') ? new Response(html) : new Response('', { status: 301 }));
    assert.equal(result.missionSource.listPage, 'test-game-walkthrough-all-chapters');
    assert.deepEqual(result.rows.map(row => row.title), ['First', 'Second']);
  }
});
