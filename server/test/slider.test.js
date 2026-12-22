const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const router = require('../routes/slider.route');

test('only admins publish and hidden slides stay private', async t => {
  process.env.TOKEN_SECRET = 'test-slider-secret';
  let stored;
  const model = mongoose.model('HomeSlider');
  t.mock.method(model, 'findById', () => ({ lean: async () => stored }));
  t.mock.method(model, 'replaceOne', async (_, value) => { stored = value; });
  const app = express();
  app.use(express.json(), router);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await require('node:events').once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port;
  const manage = (body, role = 'admin') => fetch(url + '/manage', {
    method: body ? 'PATCH' : 'GET',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + jwt.sign({ role }, process.env.TOKEN_SECRET),
    },
    body: JSON.stringify(body),
  });
  assert.equal((await fetch(url + '/manage')).status, 401);
  const config = await (await manage()).json();
  assert.equal((await manage(config, 'user')).status, 403);
  const [first, second] = config.slides;
  first.active = false;
  const update = { seconds: 0, slides: [second, first] };
  assert.equal((await manage(update)).status, 200);
  assert.deepEqual(await (await manage()).json(), update);
  assert.deepEqual(await (await fetch(url)).json(), { seconds: 0, slides: [second] });
  assert.equal((await manage({ ...update, seconds: 1 })).status, 400);
  for (const link of ['javascript:alert(1)', '//external.example']) {
    assert.equal((await manage({ seconds: 5, slides: [{ ...first, link }] })).status, 400);
  }
  assert.equal((await manage({ seconds: 5, slides: [] })).status, 200);
  assert.deepEqual((await (await fetch(url)).json()).slides, []);
});
