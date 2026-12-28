const router = require('express').Router();
const User = require('../models/user.model');
const Message = require('../models/supportMessage.model');
const verifyUser = require('../middleware/verifyUser.middleware');
const verifyAdmin = require('../middleware/verifyAdmin.middleware');
const authorize = require('../middleware/authorize.middleware');

router.post('/', verifyUser, async (req, res, next) => {
  try {
    const { kind, text } = req.body || {};
    if (!['chat', 'ticket'].includes(kind) || typeof text !== 'string' || !text.trim() || text.length > 3000)
      return res.status(400).json({ description: 'متن باید بین ۱ تا ۳۰۰۰ نویسه باشد.' });
    const user = await User.findOne({ _id: req.user._id, status: 'active', isDeleted: { $ne: true } })
      .select('sessionVersion').lean();
    if (!user || (user.sessionVersion || 0) !== (req.user.sessionVersion || 0))
      return res.status(401).json({ description: 'دوباره وارد حساب شوید.' });
    const message = await Message.create({ sender: user._id, kind, text: text.trim() });
    res.status(201).json({ data: { id: message._id, createdAt: message.createdAt } });
  } catch (error) { next(error); }
});

router.get('/', verifyAdmin, authorize('admin', 'superAdmin'), async (req, res, next) => {
  try {
    const page = Number(req.query.page || 1);
    if (!Number.isSafeInteger(page) || page < 1 || page > 100000)
      return res.status(400).json({ description: 'شماره صفحه معتبر نیست.' });
    const rows = await Message.find().sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 25)
      .limit(26).populate('sender', 'name phone email').lean();
    res.set('Cache-Control', 'no-store');
    res.json({ data: rows.slice(0, 25), hasMore: rows.length > 25 });
  } catch (error) { next(error); }
});

module.exports = router;
