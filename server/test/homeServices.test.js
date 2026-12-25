const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const router = require('../routes/homeServices.route');

test('home services preserve published order, edits and empty lists', async t => {
  const principal = require('./accountFixture')(t);
  process.env.TOKEN_SECRET = 'test-home-services';
  let saved;
  const model = mongoose.model('HomeServices');
  t.mock.method(model, 'findById', () => ({ lean: async () => saved }));
  t.mock.method(model, 'replaceOne', async (_, doc) => { saved = doc; });
  const app = express();
  app.use(express.json());
  app.use('/api/home-services', router);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await require('node:events').once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const url = origin + '/api/home-services';
  const read = async () => (await (await fetch(url)).json()).items;
  const save = (items, role = 'admin') => fetch(url, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + jwt.sign(principal(role), process.env.TOKEN_SECRET),
    },
    body: JSON.stringify({ items }),
  });
  const items = await read();
  assert.deepEqual(items.map(item => item.link), ['/games', '/products', '/products', '/products', '/games']);
  assert.ok(items.every(item => item.banner));
  for (const item of items) assert.ok((await fetch(origin + item.image)).ok);
  assert.equal((await fetch(url, { method: 'PATCH' })).status, 401);
  assert.equal((await save([], 'user')).status, 403);
  const ordered = [items[3], { title: 'تست', image: 'https://example.com/a.png', link: '/games' }, items[0]];
  assert.equal((await save(ordered)).status, 200);
  assert.deepEqual(await read(), ordered);
  for (const patch of [{ title: ' ' }, { image: '' }, { link: '//example.com' }, { link: 'javascript:alert(1)' }]) {
    assert.equal((await save([{ ...items[0], ...patch }])).status, 400);
  }
  assert.deepEqual(await read(), ordered);
  assert.equal((await save([])).status, 200);
  assert.deepEqual(await read(), []);
});
