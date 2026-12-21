import test from 'node:test';
import assert from 'node:assert/strict';
import { displayMissionImage } from '../src/pages/games/missionImage.js';

test('mission cards display imported wiki images for new and existing stages', () => {
  for (const wiki of ['farcry', 'residentevil', 'borderlands', 'witcher', 'another-game']) {
    const imageUrl = 'https://static.wikia.nocookie.net/' + wiki + '/images/a/ab/Stage.jpg/revision/latest?cb=42&format=original';
    const suggestion = { title: 'Stage', sourcePage: 'Stage', imageUrl };
    for (const existing of [[], [{ title: 'مرحله', sourcePage: 'Stage' }]]) {
      const rows = mergeStoryRows('missions', existing, storyFormRows([suggestion]));
      assert.equal(rows.length, 1);
      assert.equal(displayMissionImage(rows[0].imageUrl), '/api/games/missions/source/image?url=' + encodeURIComponent(imageUrl));
    }
  }
  assert.equal(displayMissionImage('https://static.wikia.nocookie.net.example.org/test/images/a.jpg'), '');
});
import { mergeStoryRows, missingStoryRows, reviewStoryRows, searchAliases, storyFormRows } from '../src/pages/games/storySearch.js';

test('local review keeps source identity and images across batches without changing frozen responses', async () => {
  const rows = Array.from({ length: 25 }, (_, i) => Object.freeze({
    name: 'Name ' + i, id: String(i), imageUrl: 'photo' + i, generated: true,
  }));
  const kept = await reviewStoryRows('protagonists', rows, async names => ({
    exclude: names.length === 24 ? [2] : [],
  }));
  assert.equal(kept.length, 24);
  assert.equal(kept[2].id, '3');
  assert.deepEqual(storyFormRows(kept).at(-1), { name: 'Name 24', id: '24', imageUrl: 'photo24' });
});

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
