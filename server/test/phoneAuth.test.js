const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const User = require('../models/user.model');

test('phone sign-up, replay protection and session', async t => {
  const request = global.fetch;
  let code, account;
  process.env.TOKEN_SECRET = 'test-secret';
  process.env.SMS_IR_API_KEY = 'test';
  process.env.SMS_IR_TEMPLATE_ID = '123';
  t.mock.method(global, 'fetch', async (_, options) => {
    code = JSON.parse(options.body).parameters[0].value;
    return Response.json({ status: 1 });
  });
  t.mock.method(User, 'findOne', filter => filter.phone ? account : {
    select: () => ({ lean: () => account }),
  });
  t.mock.method(User, 'create', async fields => {
    account = new User(fields);
    await account.validate();
    return account;
  });
  const app = express();
  app.use(express.json(), require('../routes/accountProfile.route'));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await require('node:events').once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port;
  const phone = '09123456789';
  const post = (path, body) => request(url + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  assert.equal((await post('/send-code', { phone: '123' })).status, 400);
  assert.equal((await post('/send-code', { phone })).status, 200);
  assert.equal((await post('/send-code', { phone })).status, 429);
  assert.equal((await post('/verify-code', { phone, code: '000000' })).status, 400);
  assert.equal(account, undefined);
  const response = await post('/verify-code', { phone, code });
  assert.equal(response.status, 200);
  const { accessToken } = await response.json();
  assert.equal((await post('/verify-code', { phone, code })).status, 400);
  const me = await request(url + '/me', { headers: { Authorization: 'Bearer ' + accessToken } });
  assert.equal((await me.json()).data.phone, phone);
});

test('email registration and returning login use only the verified address', async t => {
  Object.assign(process.env, {
    TOKEN_SECRET: 'test-secret', SMTP_HOST: 'mail.example.com', SMTP_PORT: '587',
    SMTP_USER: 'test', SMTP_PASS: 'test', SMTP_FROM: 'login@example.com',
  });
  const email = 'buyer@example.com';
  let message, account;
  t.mock.method(require('nodemailer'), 'createTransport', () => ({
    sendMail: async mail => { message = mail; },
  }));
  t.mock.method(User, 'findOne', async filter => {
    assert.equal(filter.email, email);
    return account;
  });
  const create = t.mock.method(User, 'create', async fields => {
    account = new User(fields);
    await account.validate();
    return account;
  });
  const app = express();
  app.use(express.json(), require('../routes/accountProfile.route'));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await require('node:events').once(server, 'listening');
  const post = (path, body) => fetch('http://127.0.0.1:' + server.address().port + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  assert.equal((await post('/send-code', { email: 'bad@' })).status, 400);
  assert.equal((await post('/send-code', { email, phone: '09123456789' })).status, 400);
  const now = Date.now();
  t.mock.method(Date, 'now', () => now);
  for (const time of [now, now + 61000]) {
    Date.now.mock.mockImplementation(() => time);
    assert.equal((await post('/send-code', { email: email.toUpperCase() })).status, 200);
    assert.equal(message.to.address, email);
    const code = message.text.match(/\d{6}/)[0];
    assert.ok(message.html.includes('>' + code + '<'));
    assert.ok(message.html.includes('cid:' + message.attachments[0].cid));
    assert.ok(require('node:fs').existsSync(message.attachments[0].path));
    assert.equal((await post('/verify-code', { email: 'other@example.com', code })).status, 400);
    assert.equal((await post('/verify-code', { email, code })).status, 200);
    assert.equal((await post('/verify-code', { email, code })).status, 400);
  }
  assert.equal(create.mock.callCount(), 1);
  assert.equal(account.email, email);
});
