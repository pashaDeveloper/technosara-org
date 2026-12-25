const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const router = require('../routes/slider.route');

test('only admins publish and hidden slides stay private', async t => {
  const principal = require('./accountFixture')(t);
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
      Authorization: 'Bearer ' + jwt.sign(principal(role), process.env.TOKEN_SECRET),
    },
    body: JSON.stringify(body),
  });
  assert.equal((await fetch(url + '/manage')).status, 401);
  const config = await (await manage()).json();
  const games = config.slides.filter(item => item.link.startsWith('/games?search='));
  assert.deepEqual(games.map(item => item.image), [
    '/api/slider/art/lucia.png', '/api/slider/art/geralt.png', '/api/slider/art/price.png',
  ]);
  for (const item of config.slides) {
    const file = require('node:path').basename(item.image);
    assert.ok(require('node:fs').existsSync(require('node:path').join(__dirname, '../assets/slider', file)));
  }
  assert.equal((await manage(config)).status, 200);
  assert.deepEqual(await (await fetch(url)).json(), config);
  assert.equal((await manage(config, 'user')).status, 403);
  const [first, second] = config.slides;
  second.zoom = 1.45;
  for (const zoom of [0.9, 3.1]) {
    assert.equal((await manage({ seconds: 5, slides: [{ ...second, zoom }] })).status, 400);
  }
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
