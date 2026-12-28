const router = require('express').Router();
const { Types, isObjectIdOrHexString } = require('mongoose');
const User = require('../models/user.model');
const Product = require('../models/retailProduct.model');
const cart = require('../services/cart.service');

const fail = (res, status, description) => res.status(status).json({ acknowledgement: false, description });
const unauthorized = res => fail(res, 401, 'لطفاً دوباره وارد حساب شوید.');

router.use(require('../middleware/verifyUser.middleware'), async (req, res, next) => {
  try {
    const { _id, sessionVersion = 0 } = req.user;
    if (!isObjectIdOrHexString(_id)) return unauthorized(res);
    req.owner = { _id, status: 'active', isDeleted: { $ne: true },
      sessionVersion: sessionVersion === 0 ? { $in: [0, null] } : sessionVersion };
    req.account = await User.findOne(req.owner).select('cart').lean();
    if (!req.account) return unauthorized(res);
    next();
  } catch (error) { next(error); }
});

router.get('/get-from-cart', async (req, res, next) => {
  try {
    res.json({ acknowledgement: true, data: await cart.items(req.account.cart) });
  } catch (error) { next(error); }
});

router.post('/add-to-cart', async (req, res, next) => {
  try {
    const { product, quantity } = req.body || {};
    if (!isObjectIdOrHexString(product) || !Number.isSafeInteger(quantity) || quantity < 1)
      return fail(res, 400, 'شناسه یا تعداد کالا معتبر نیست.');
    if (!await Product.exists({ ...cart.available, _id: product, 'campaign.state': { $ne: 'sold-out' } }))
      return fail(res, 404, 'کالا موجود نیست.');
    const id = new Types.ObjectId(product);
    // Merge concurrent additions in a single document update.
    const result = await User.updateOne(req.owner, [{ $set: { cart: { $cond: [
      { $in: [id, { $ifNull: ['$cart.product', []] }] },
      { $map: { input: '$cart', as: 'item', in: { $cond: [
        { $eq: ['$$item.product', id] },
        { $mergeObjects: ['$$item', { quantity: { $add: ['$$item.quantity', quantity] } }] },
        '$$item',
      ] } } },
      { $concatArrays: [{ $ifNull: ['$cart', []] }, [{ _id: new Types.ObjectId(), product: id, quantity }]] },
    ] } } }], { updatePipeline: true });
    if (!result.matchedCount) return unauthorized(res);
    res.json({ acknowledgement: true, description: 'کالا به سبد خرید اضافه شد.' });
  } catch (error) { next(error); }
});

router.delete('/delete-cart/:id', async (req, res, next) => {
  try {
    const id = req.params.id;
    if (!isObjectIdOrHexString(id)) return fail(res, 400, 'شناسه معتبر نیست.');
    const result = await User.updateOne({ ...req.owner, 'cart._id': id }, { $pull: { cart: { _id: id } } });
    if (!result.matchedCount) return fail(res, 404, 'کالا در سبد خرید پیدا نشد.');
    res.json({ acknowledgement: true, description: 'کالا از سبد خرید حذف شد.' });
  } catch (error) { next(error); }
});

module.exports = router;
