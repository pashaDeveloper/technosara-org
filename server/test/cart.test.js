const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const { ObjectId } = require('mongoose').Types;
const User = require('../models/user.model');
const Product = require('../models/retailProduct.model');

test('cart routes enforce login, validate additions, return products and scope removals', async t => {
  process.env.TOKEN_SECRET = 'cart-test-only';
  const app = express();
  app.use(express.json());
  app.use('/api/cart', require('../routes/cart.route'));
  app.use('/api/user', require('../routes/accountProfile.route'));
  const server = app.listen(0, '127.0.0.1');
  await require('node:events').once(server, 'listening');
  t.after(() => server.close());
  const owner = new ObjectId(), product = new ObjectId(), item = new ObjectId();
  const token = jwt.sign({ _id: String(owner) }, process.env.TOKEN_SECRET);
  const request = (path, method, body, auth = true) => fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
    method, headers: { 'Content-Type': 'application/json', ...(auth && { Authorization: 'Bearer ' + token }) },
    body: JSON.stringify(body),
  });
  t.mock.method(User.collection, 'findOne', async filter => {
    assert.ok(owner.equals(filter._id));
    return { _id: owner, cart: [{ _id: item, product, quantity: 2 }] };
  });
  t.mock.method(Product.collection, 'findOne', async () => ({ _id: product }));
  t.mock.method(Product.collection, 'find', () => ({ toArray: async () => [{ _id: product, title: 'Test' }] }));
  const writes = [];
  t.mock.method(User.collection, 'updateOne', async (filter, update) => {
    assert.ok(owner.equals(filter._id));
    writes.push(update);
    return { matchedCount: 1 };
  });
  const add = 'cart/add-to-cart';
  assert.equal((await request(add, 'POST', {}, false)).status, 401);
  assert.equal((await request(add, 'POST', { product, quantity: -1 })).status, 400);
  assert.equal((await request(add, 'POST', { product, quantity: 2 })).status, 200);
  assert.equal(writes.length, 1);
  assert.ok(writes[0][0].$set.cart.$cond[0].$in[0].equals(product));
  const rows = (await (await request('cart/get-from-cart', 'GET')).json()).data;
  assert.equal(rows[0].product.title, 'Test');
  assert.deepEqual((await (await request('user/me', 'GET')).json()).data.cart, rows);
  assert.equal((await request('cart/delete-cart/' + item, 'DELETE')).status, 200);
  assert.ok(writes[1].$pull.cart._id.equals(item));
});
