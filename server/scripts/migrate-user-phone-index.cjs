const mongoose = require('mongoose');
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../.env'), override: true });
const User = require('../models/user.model');

async function migrate() {
  await mongoose.connect(process.env.MONGO_URI || process.env.ATLAS_URI || 'mongodb://127.0.0.1:27017/technosara', {
    dbName: process.env.DB_NAME || undefined,
    autoIndex: false,
  });
  const users = User.collection;
  const [key, options] = User.schema.indexes().find(([, opts]) => opts.name === 'unique_user_phone');
  // Keep uniqueness enforced while replacing the legacy index.
  await users.createIndex(key, options);
  const legacy = (await users.indexes()).find(index => index.name === 'phone_1');
  if (legacy?.unique && legacy.key.phone === 1 && Object.keys(legacy.key).length === 1) {
    await users.dropIndex(legacy.name);
  }
  console.log('User phone index ready');
}

migrate().catch(error => {
  console.error(error.name, error.code);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
