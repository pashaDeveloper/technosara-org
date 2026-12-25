const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const Admin = require('../models/admin.model');
const User = require('../models/user.model');
const { phoneSecret } = require('../middleware/verifyUser.middleware');

test('account approvals, session revocation and protected owners', async t => {
  process.env.TOKEN_SECRET = 'account-test-only';
  const dbName = 'technosara_accounts_test_' + process.pid + '_' + Date.now();
  await mongoose.connect(process.env.ACCOUNTS_TEST_URI || 'mongodb://127.0.0.1:27017', {
    dbName, serverSelectionTimeoutMS: 3000,
  });
  t.after(async () => {
    assert.equal(mongoose.connection.name, dbName);
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  const app = express();
  app.use(express.json());
  app.use('/admin', require('../routes/admin.route'));
  app.use('/user', require('../routes/accountProfile.route'));
  app.use('/users', require('../routes/user.route'));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  function request(path, token, body, method = body ? 'PATCH' : 'GET') {
    return fetch('http://127.0.0.1:' + server.address().port + path, {
      method, headers: { 'Content-Type': 'application/json', ...(token && { authorization: 'Bearer ' + token }) },
      body: body && JSON.stringify(body),
    });
  }
  const password = 'example-password';
  const owner = await Admin.create({ name: 'Owner', email: 'owner@example.org', password, role: 'superAdmin' });
  const staff = await Admin.create({ name: 'Staff', email: 'staff@example.org', password, status: 'inactive' });
  const user = await User.create({ name: 'Customer', phone: '09123456789', email: 'placeholder@phone.invalid', password });
  const login = account => request('/admin/sign-in', null, { email: account.email, password }, 'POST');
  const token = (await (await login(owner)).json()).accessToken;
  assert.ok(token);
  const adminList = '/admin/accounts/admins';
  const users = '/admin/accounts/users';
  const change = (path, action, version = 0, extra = {}) => request(path, token, { action, version, ...extra });
  const adminPath = adminList + '/' + staff.id;
  const userPath = users + '/' + user.id;
  assert.equal((await request(users)).status, 401);
  assert.equal((await request('/users')).status, 401);
  assert.equal((await change(adminList + '/' + owner.id, 'disable')).status, 403);
  assert.equal((await login(staff)).status, 401);
  assert.equal((await change(adminPath, 'enable')).status, 409);
  assert.equal((await change(adminPath, 'approve')).status, 200);
  const staffToken = (await (await login(staff)).json()).accessToken;
  assert.ok(staffToken);
  assert.equal((await request(users, staffToken)).status, 403);
  assert.equal((await request(userPath, staffToken, { action: 'disable', version: 0 })).status, 403);
  assert.equal((await request('/admin/session', staffToken)).status, 200);
  assert.equal((await change(adminPath, 'disable')).status, 200);
  assert.equal((await request('/admin/session', staffToken)).status, 401);
  assert.equal((await change(adminPath, 'enable', 1)).status, 200);
  assert.equal((await request('/admin/session', staffToken)).status, 401);
  const fresh = (await (await login(staff)).json()).accessToken;
  assert.equal((await request('/admin/session', fresh)).status, 200);
  assert.equal((await change(adminPath, 'signOut', 1)).status, 200);
  assert.equal((await request('/admin/session', fresh)).status, 401);
  const mobile = 'phone.' + jwt.sign({ _id: user.id, role: 'user' }, phoneSecret());
  assert.equal((await request('/user/me', mobile)).status, 200);
  const result = await (await request(users + '?filter=unapproved&search=0912', token)).json();
  assert.equal(result.total, 1);
  assert.equal(result.rows[0].email, '');
  assert.equal(result.rows[0].password, undefined);
  assert.equal((await change(userPath, 'rename', 0, { name: 'Changed', role: 'superAdmin' })).status, 200);
  assert.equal((await User.findById(user.id)).role, 'user');
  assert.equal((await change(userPath, 'approve')).status, 200);
  assert.equal((await change(userPath, 'archive')).status, 409);
  assert.equal((await change(userPath, 'disable')).status, 200);
  assert.equal((await request('/user/me', mobile)).status, 401);
  assert.equal((await change(userPath, 'enable')).status, 409);
  assert.equal((await change(userPath, 'enable', 1)).status, 200);
  assert.equal((await request('/user/me', mobile)).status, 401);
  assert.equal((await change(userPath, 'disable', 1)).status, 200);
  assert.equal((await change(userPath, 'archive', 2)).status, 200);
  assert.equal((await (await request(users, token)).json()).total, 0);
});
