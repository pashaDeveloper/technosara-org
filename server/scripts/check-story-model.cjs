const assert = require('node:assert/strict');
const { available, generate } = require('../services/storyGenerator.service');
const { destination } = require('./install-story-model.cjs');

async function check() {
  assert.ok(available(), 'Enable STORY_GENERATOR and run npm run story:model first');
  console.log('Testing local inference with', destination);
  const signal = AbortSignal.timeout(120000);
  const game = { title: 'Portal', section: 'protagonists' };
  const review = await generate({ ...game, candidates: [
    { id: '0', name: 'Chell' }, { id: '1', name: 'GLaDOS' },
  ] }, signal);
  assert.ok(Array.isArray(review.exclude));
  const selection = await generate({ ...game, items: [
    { id: '0', name: 'Chell', source: 'Chell solves puzzles.', summarize: false,
      images: [{ key: '0', filename: 'GLaDOS_portrait.jpg' }, { key: '1', filename: 'Chell_portrait.jpg' }] },
  ] }, signal);
  assert.ok(['0', '1', 'none'].includes(selection[0].image));
  console.log({ review, selection });
  assert.ok(!review.exclude.length && selection[0].image === '1', 'Review the model output before enabling automatic insertion');
}

check().then(() => process.exit(0), error => {
  console.error(error.message);
  process.exit(1);
});
