const express = require('express');
const router = express.Router();
const path = require('node:path');
const mongoose = require('mongoose');
const verify = require('../middleware/verifyAdmin.middleware');
const authorize = require('../middleware/authorize.middleware');

const defaults = [
  { title: 'نصب بازی', image: '/api/home-services/art/install.png', link: '/games', banner: true },
  { title: 'لوازم جانبی', image: '/api/home-services/art/accessories.png', link: '/products', banner: true },
  { title: 'اکشن فیگور و اکسسوری', image: '/api/home-services/art/figures.png', link: '/products', banner: true },
  { title: 'حساب‌ها و اشتراک‌ها', image: '/api/home-services/art/accounts.png', link: '/products', banner: true },
  { title: 'بازی و کنسول', image: '/api/home-services/art/consoles.png', link: '/games', banner: true },
];

function validPath(value) {
  if (/[\s\\\x00-\x1f]/.test(value)) return false;
  if (value.startsWith('/')) return !value.startsWith('//');
  if (!value.startsWith('https://')) return false;
  try { return Boolean(new URL(value).hostname); } catch { return false; }
}

const service = new mongoose.Schema({
  banner: Boolean,
  title: { type: String, trim: true, required: true, maxlength: 60 },
  image: { type: String, trim: true, required: true, maxlength: 2048, validate: validPath },
  link: { type: String, trim: true, default: '', maxlength: 2048, validate: v => v === '' || validPath(v) },
}, { _id: false });

// Order is stored atomically with the items in a single document.
const HomeServices = mongoose.model('HomeServices', new mongoose.Schema({
  _id: String,
  items: [service],
}));

router.use('/art', express.static(path.join(__dirname, '../assets/home-services')));
router.get('/', async (req, res, next) => {
  try {
    const saved = await HomeServices.findById('home').lean();
    res.set('Cache-Control', 'no-store').json({ items: saved?.items ?? defaults });
  } catch (error) { next(error); }
});

router.patch('/', verify, authorize('superAdmin', 'admin'), async (req, res, next) => {
  try {
    const items = req.body?.items;
    if (!Array.isArray(items) || items.some(item => !item ||
        typeof item.title !== 'string' || typeof item.image !== 'string' ||
        (item.link !== undefined && typeof item.link !== 'string'))) return res.sendStatus(400);
    const config = new HomeServices({ _id: 'home', items });
    await config.validate();
    await HomeServices.replaceOne({ _id: 'home' }, config.toObject(), { upsert: true });
    res.json({ items: config.items });
  } catch (error) {
    if (error.name === 'ValidationError') {
      return res.status(400).json({ description: 'عنوان، تصویر و لینک موارد را بررسی کنید.' });
    }
    next(error);
  }
});

module.exports = router;
