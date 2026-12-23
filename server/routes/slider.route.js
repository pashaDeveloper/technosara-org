const router = require('express').Router();
const mongoose = require('mongoose');
const verify = require('../middleware/verifyAdmin.middleware');
const authorize = require('../middleware/authorize.middleware');
const admin = [verify, authorize('superAdmin', 'admin')];

function gameSlide(title, label, description, art, search) {
  return {
    title, label, description, image: '/api/slider/art/' + art,
    link: '/games?search=' + encodeURIComponent(search), button: 'مشاهده بازی',
    color: '#f97316', fit: 'contain', active: true,
  };
}

const defaults = {
  seconds: 5,
  slides: [
    gameSlide('Grand Theft Auto VI', 'سرقت بزرگ اتومبیل 6',
      'یک شهر آفتابی، هزاران فرصت برای زندگی بهتر و دنیایی که پشت لبخندهایش چیزی جز جنایت، خیانت و هرج‌ومرج پنهان نشده است. به لئونیدا خوش آمدید!',
      'lucia.png', 'Grand Theft Auto VI'),
    { title: 'پلی‌استیشن ۵ اسلیم', label: 'نسل پنجم، در ابعادی کوچک‌تر', description: 'کنسول‌های پلی‌استیشن، دسته‌های دوال‌سنس و لوازم جانبی را در تکنوسرا ببین.',
      image: '/api/slider/art/ps5-slim.webp', link: '/products', button: 'مشاهده محصولات', color: '#f5c5df', fit: 'contain', active: true },
    { title: 'ایکس‌باکس سری ایکس', label: 'بازی روی صفحه بزرگ', description: 'از مسابقه‌های جاده‌ای تا ماجراجویی‌های جهان‌باز، بازی بعدی‌ات را انتخاب کن.',
      image: '/api/slider/art/xbox-series-x.webp', link: '/games', button: 'مرور بازی‌ها', color: '#f5c5df', fit: 'contain', active: true },
    gameSlide('The Witcher 3: Wild Hunt - Remastered', 'ویچر 3: شکار وحشیانه – نسخه بازسازی شده',
      'بعضی بازی‌ها را تمام می‌کنی و فراموششان می‌کنی؛ بعضی دیگر کاری می‌کنند دلت برای جهانی تنگ شود که هرگز واقعاً وجود نداشته است.',
      'geralt.png', 'The Witcher 3'),
    gameSlide('Call of Duty: Modern Warfare 4', 'ندای وظیفه: جنگاوری مدرن 4',
      'وقتی جنگ از کنترل خارج می‌شود، حتی افسانه‌هایی مثل کاپیتان پرایس هم دیگر نمی‌توانند به قوانین قدیمی اعتماد کنند.',
      'price.png', 'Modern Warfare 4'),
  ],
};

function safeUrl(value) {
  if (/[\s\\]/.test(value)) return false;
  if (value.startsWith('/')) return !value.startsWith('//');
  try { return new URL(value).protocol === 'https:'; } catch { return false; }
}

const slide = new mongoose.Schema({
  title: { type: String, trim: true, required: true, maxlength: 55 },
  label: { type: String, trim: true, maxlength: 55 },
  description: { type: String, trim: true, maxlength: 145 },
  image: { type: String, required: true, maxlength: 2048, validate: safeUrl },
  link: { type: String, required: true, maxlength: 1024, validate: safeUrl },
  button: { type: String, required: true, trim: true, maxlength: 32 },
  color: { type: String, required: true, match: /^#[a-f0-9]{6}$/i },
  fit: { type: String, required: true, enum: ['contain', 'cover'] },
  zoom: { type: Number, min: 1, max: 3 },
  active: { type: Boolean, required: true },
}, { _id: false });

const Slider = mongoose.model('HomeSlider', new mongoose.Schema({
  _id: String,
  seconds: { type: Number, min: 0, max: 60, required: true, validate: n => Number.isInteger(n) && (n === 0 || n >= 3) },
  slides: { type: [slide], validate: list => list.length <= 20 && list.every(Boolean) },
}));

function read(includeHidden) {
  return async (req, res, next) => {
    try {
      const { seconds, slides } = await Slider.findById('home').lean() || defaults;
      res.json({ seconds, slides: includeHidden ? slides : slides.filter(item => item.active) });
    } catch (error) { next(error); }
  };
}

router.get('/', read(false));
router.get('/manage', ...admin, read(true));
router.patch('/manage', ...admin, async (req, res, next) => {
  try {
    const { seconds, slides } = req.body || {};
    if (!Array.isArray(slides)) return res.sendStatus(400);
    const config = new Slider({ _id: 'home', seconds, slides });
    await config.validate();
    await Slider.replaceOne({ _id: 'home' }, config.toObject(), { upsert: true });
    res.json({ seconds: config.seconds, slides: config.slides });
  } catch (error) {
    if (error.name === 'ValidationError') {
      return res.status(400).json({ description: 'فیلدهای اسلایدها را بررسی کنید. نشانی باید با / یا https:// شروع شود.' });
    }
    next(error);
  }
});

module.exports = router;
