import test from 'node:test';
import assert from 'node:assert/strict';
import { xboxEditions, consoleLinks } from '../src/pages/games/downloadUtils.js';

test('keep the requested Xbox bundle selected alongside individual editions', () => {
  const children = ['A', 'B'].map(id => ({ id, bundleId: 'C', title: id }));
  const result = xboxEditions(children, 'C', 'Game');
  assert.deepEqual(result.ids, ['C']);
  assert.deepEqual(result.candidates.map(item => item.id), ['C', 'A', 'B']);
});

test('choose a unique exact title and leave ambiguous Xbox editions for manual selection', () => {
  const rows = [{ id: 'A', title: 'Game™' }, { id: 'B', title: 'Game Deluxe' }];
  assert.deepEqual(xboxEditions(rows, undefined, 'game').ids, ['A']);
  assert.deepEqual(xboxEditions(rows, undefined, 'Other').ids, []);
});

test('register Xbox and PS together with matching platform IDs and retain existing Xbox metadata', () => {
  const xbox = [{ platform: 'Xbox Series X|S', url: 'https://a.xboxlive.com/game', size: 10, market: 'US', productId: 'A' }];
  const sony = [{ platform: 'PS5', provider: 'psxhub', url: 'https://a.dl.playstation.net/game.pkg' }];
  const choices = [{ code: 'xbox_series_xs', _id: '1' }, { name: 'PlayStation 5', _id: '2' }];
  const links = consoleLinks(xbox, sony, choices, []);
  assert.deepEqual(links.map(row => [row.provider, row.platform_id]), [['skydevil', '1'], ['psxhub', '2']]);
  assert.equal(links[0].bytes, 10);
  assert.deepEqual(consoleLinks([{ ...xbox[0], market: 'GB' }], sony, choices, links), links);
});
