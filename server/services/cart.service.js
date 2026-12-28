const Product = require('../models/retailProduct.model');
require('../models/retailReferences.models');

const available = { status: { $in: ['active', null] }, isDeleted: { $ne: true } };

async function items(cart) {
  if (!cart?.length) return [];
  const products = await Product.find({ ...available, _id: { $in: cart.map(row => row.product) } })
    .select('title summary thumbnail price store brand category campaign')
    .populate(['store', 'brand', 'category'].map(path => ({ path, select: 'title' }))).lean();
  const byId = new Map(products.map(product => [String(product._id), product]));
  return cart.map(row => ({ ...row, product: byId.get(String(row.product)) })).filter(row => row.product);
}

module.exports = { available, items };
