const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const User = require('../models/user.model');
const jwt = require('jsonwebtoken');

test('profile accepts gallery pictures and resized WebP uploads only', async t => {
  process.env.TOKEN_SECRET = 'profile-test';
  const _id = 'c'.repeat(24);
  const token = jwt.sign({ _id }, process.env.TOKEN_SECRET);
  t.mock.method(User, 'findOne', () => ({
    select: () => ({ lean: () => ({ _id, email: 'test@example.org', phone: '09123456789' }) }),
  }));
  let saved;
  t.mock.method(User, 'updateOne', async (_, update) => {
    saved = update.$set['avatar.url'];
    return { matchedCount: 1 };
  });
  const app = express();
  app.use(express.json(), require('../routes/accountProfile.route'));
  const server = app.listen(0, '127.0.0.1');
  await require('node:events').once(server, 'listening');
  t.after(() => server.close());
  const submit = async avatar => (await fetch('http://127.0.0.1:' + server.address().port + '/complete-profile', {
    method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Test', avatar }),
  })).status;
  assert.equal(await submit('/avatar/female/51.png'), 200);
  assert.equal(saved, '/avatar/female/51.png');
  assert.equal(await submit('/avatar/male/51.png'), 400);
  assert.equal(await submit('https://example.com/image.jpg'), 400);
  assert.equal(await submit('data:image/webp;base64,AAAA'), 400);
  const sharp = require('sharp');
  const bytes = await sharp({ create: { width: 384, height: 384, channels: 3, background: 'blue' } }).webp().toBuffer();
  assert.equal(await submit('data:image/webp;base64,' + bytes.toString('base64')), 200);
  assert.equal((await sharp(Buffer.from(saved.split(',')[1], 'base64')).metadata()).width, 256);
  assert.equal(await submit(''), 200);
  assert.equal(saved, '');
});

test('profile code is bound to the account, separate from login and single use', async t => {
  process.env.TOKEN_SECRET = 'profile-test';
  process.env.SMS_IR_API_KEY = 'test';
  process.env.SMS_IR_TEMPLATE_ID = '123';
  const request = global.fetch;
  let code, saved;
  t.mock.method(global, 'fetch', async (_, options) => {
    code = JSON.parse(options.body).parameters[0].value;
    return Response.json({ status: 1 });
  });
  t.mock.method(User, 'findOne', filter => ({
    select: () => ({ lean: () => ({ _id: filter._id, email: 'test@example.org' }) }),
  }));
  t.mock.method(User, 'updateOne', async (filter, update) => {
    saved = update.$set;
    return { matchedCount: 1 };
  });
  const app = express();
  app.use(express.json(), require('../routes/accountProfile.route'));
  const server = app.listen(0, '127.0.0.1');
  await require('node:events').once(server, 'listening');
  t.after(() => server.close());
  const phone = '09123456789';
  const post = async (path, id = 'a') => {
    const token = jwt.sign({ _id: id.repeat(24) }, process.env.TOKEN_SECRET);
    const response = await request('http://127.0.0.1:' + server.address().port + '/' + path, {
      method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: JSON.stringify({ phone, code, name: 'Test' }),
    });
    return response.status;
  };
  assert.equal(await post('profile-code'), 200);
  assert.equal(await post('verify-code'), 400);
  assert.equal(await post('complete-profile', 'b'), 400);
  assert.equal(saved, undefined);
  assert.equal(await post('complete-profile'), 200);
  assert.deepEqual(saved, { name: 'Test', phone });
  assert.equal(await post('complete-profile'), 400);
});
