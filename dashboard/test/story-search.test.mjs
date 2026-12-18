import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeStoryRows, missingStoryRows, searchAliases } from '../src/pages/games/storySearch.js';

test('fill gaps without changing IDs, manual pictures, Persian descriptions or order', () => {
  const old = [{ id: 'Q1', name: 'Jade', imageUrl: 'manual' }];
  const result = mergeStoryRows('protagonists', old, [{ id: 'Q2', name: 'Jade', imageUrl: 'new', description_fa: 'معرفی' }]);
  assert.deepEqual(result, [{ ...old[0], description_fa: 'معرفی' }]);
  assert.equal(old[0].description_fa, undefined);
  const missions = [{ title: 'اول', sourcePage: 'first', order: 4, description: 'توضیح من' }];
  assert.deepEqual(mergeStoryRows('missions', missions, [
    { title: 'First', sourcePage: 'first', imageUrl: 'screen', description: 'توضیح جدید' },
    { title: 'Next' },
  ]), [{ ...missions[0], imageUrl: 'screen' }, { title: 'Next', order: 5 }]);
});

test('ignore generic franchise abbreviations and other numbered games', () => {
  assert.deepEqual(searchAliases('Far Cry 3 Deluxe Edition', ['FC', 'Far Cry 4', 'FC3']), ['Far Cry 3']);
});

test('preserve existing characters and missions across sources', () => {
  assert.deepEqual(missingStoryRows('protagonists', [{ name: 'Kyle Crane' }],
    [{ name: 'Kyle Crane' }, { name: 'Jade' }, { name: 'JADE' }]), [{ name: 'Jade' }]);
  assert.deepEqual(missingStoryRows('missions', [{ title: 'اول', sourcePage: 'first' }],
    [{ title: 'First', sourcePage: 'first' }, { title: 'Next' }]), [{ title: 'Next' }]);
});
