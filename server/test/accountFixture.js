const { randomBytes } = require('node:crypto');
const Admin = require('../models/admin.model');

// Route unit tests run without MongoDB. Only the principal lookup is stubbed.
module.exports = function accountFixture(t) {
  const accounts = new Map();
  t.mock.method(Admin, 'findOne', filter => ({
    select: () => ({ lean: async () => accounts.get(filter._id) || null }),
  }));
  return role => {
    const _id = randomBytes(12).toString('hex');
    const account = { _id, role, status: 'active', sessionVersion: 0 };
    accounts.set(_id, account);
    return account;
  };
};
