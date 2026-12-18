const test = require('node:test');
const assert = require('node:assert/strict');
const { generate } = require('../services/gameStoryDraft.service');
const Characters = require('../models/gameProtagonists.model');

test('429 responses distinguish quota, rate and spending limits without exposing upstream details', async t => {
  const { handler } = require('../services/gameStoryDraft.service');
  const previous = process.env.OPENAI_API_KEY;
  t.after(() => {
    if (previous === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previous;
  });
  process.env.OPENAI_API_KEY = 'test';
  let code;
  t.mock.method(global, 'fetch', async () => Response.json({ error: { code, message: 'private' } }, { status: 429 }));
  const res = { status(n) { assert.equal(n, 429); return this; }, json(body) { return body.message; } };
  for (const [reason, match] of [['insufficient_quota', /پلاس/], ['rate_limit_exceeded', /موقت/],
    ['project_spend_limit_exceeded', /پروژه/], ['unknown', /مشخص نیست/]]) {
    code = reason;
    const message = await handler({ body: { title: 'Example', section: 'summary' } }, res);
    assert.match(message, match);
    assert.doesNotMatch(message, /private/);
  }
});

function draft(section, items, status = 'completed') {
  return generate('Example', section, 'test', async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(JSON.parse(options.body).text.format.strict, true);
    return { ok: true, json: async () => ({ status, output: [
      { type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ items }) }] },
    ] }) };
  });
}

test('missions retain campaign order after deduplication', async () => {
  const first = { title: 'آغاز', chapter: '', description: 'شروع داستان' };
  assert.deepEqual(await draft('missions', [first, first, { ...first, title: 'پایان' }]),
    [{ ...first, order: 1 }, { ...first, title: 'پایان', order: 2 }]);
});

test('characters validate against storage schema and ignore external image URLs', async () => {
  const row = { name: 'Example', role: 'supporting', description_fa: 'همراه قهرمان', imageUrl: 'https://example.com' };
  const protagonists = await draft('characters', [row]);
  assert.equal(protagonists[0].imageUrl, undefined);
  await new Characters({ _id: '0123456789abcdef01234567', protagonists }).validate();
  await assert.rejects(draft('characters', [{ ...row, role: 'unknown' }]), /Invalid role/);
});

test('incomplete drafts are rejected', async () => {
  await assert.rejects(draft('missions', [], 'incomplete'), /Incomplete/);
});

test('summary accepts one Persian paragraph or no result and rejects markup', async () => {
  const row = { description: 'در این بازی مسیر بازگشت به خانه را پیدا می‌کنید.' };
  assert.deepEqual(await draft('summary', [row]), [row]);
  assert.deepEqual(await draft('summary', []), []);
  await assert.rejects(draft('summary', [row, row]), /Invalid list/);
  await assert.rejects(draft('summary', [{ description: '<b>متن</b>' }]), /Invalid summary/);
});
