const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/user.model');
const Admin = require('../models/admin.model');
const Message = require('../models/supportMessage.model');

test('authenticated submissions reach only the administrative inbox', async t => {
  process.env.TOKEN_SECRET = 'test-support';
  const user = 'a'.repeat(24), admin = 'b'.repeat(24);
  const rows = [];
  t.mock.method(User.collection, 'findOne', async () => ({ _id: user }));
  t.mock.method(Admin.collection, 'findOne', async filter => String(filter._id) === admin ? { role: 'admin' } : null);
  t.mock.method(Message.collection, 'insertOne', async doc => {
    rows.push(doc);
    return { insertedId: doc._id };
  });
  t.mock.method(Message.collection, 'find', () => ({ toArray: async () => rows }));
  t.mock.method(User.collection, 'find', () => ({ toArray: async () => [{ _id: user, name: 'Test' }] }));
  const app = express();
  app.use(express.json(), require('../routes/supportMessage.route'));
  const server = app.listen(0, '127.0.0.1');
  await require('node:events').once(server, 'listening');
  t.after(() => server.close());
  const request = (id, body) => fetch('http://127.0.0.1:' + server.address().port, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(id && { authorization: 'Bearer ' +
      jwt.sign({ _id: id, role: id === admin ? 'admin' : 'user' }, process.env.TOKEN_SECRET) }) },
    body: JSON.stringify(body),
  });
  assert.equal((await request(null, { kind: 'chat', text: 'test' })).status, 401);
  assert.equal((await request(user, { kind: 'chat', text: '   ' })).status, 400);
  assert.equal((await request(user, { kind: 'chat', text: ' Hello ', sender: admin })).status, 201);
  assert.equal((await request(user, { kind: 'ticket', text: 'Help' })).status, 201);
  assert.equal((await request(user)).status, 401);
  const inbox = await request(admin);
  assert.equal(inbox.status, 200);
  const { data } = await inbox.json();
  assert.deepEqual(data.map(row => row.text), ['Hello', 'Help']);
  assert.equal(data[0].sender._id, user);
});
