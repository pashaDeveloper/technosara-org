const router = require('express').Router();
const { randomInt, randomBytes } = require('node:crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/user.model');
const { phoneSecret } = require('../middleware/verifyUser.middleware');

const nodemailer = require('nodemailer');
const loginCode = require('../email/loginCode');
const validator = require('validator');

const pending = new Map();
const limits = new Map();
const minute = 60000;

setInterval(() => {
  for (const map of [pending, limits]) {
    for (const [key, item] of map) if (item.expires <= Date.now()) map.delete(key);
  }
}, minute).unref();

function allowed(key, max, duration) {
  let item = limits.get(key);
  if (!item || item.expires <= Date.now()) {
    item = { count: 0, expires: Date.now() + duration };
    limits.set(key, item);
  }
  return ++item.count <= max;
}

router.post(['/send-code', '/verify-code'], (req, res, next) => {
  const { phone, email } = req.body || {};
  if (typeof phone === 'string' && email === undefined && /^09[0-9]{9}$/.test(phone)) {
    req.address = { phone };
  } else if (typeof email === 'string' && phone === undefined &&
      validator.isEmail(email.trim(), { allow_utf8_local_part: false }) &&
      !email.trim().toLowerCase().endsWith('.invalid')) {
    req.address = { email: email.trim().toLowerCase() };
  } else {
    return res.status(400).json({ description: 'ایمیل یا شماره تلفن معتبر نیست.' });
  }
  next();
});

router.post('/send-code', async (req, res) => {
  const { phone, email } = req.address;
  const destination = email || phone;
  const { SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  const port = Number(process.env.SMTP_PORT || 587);
  const key = process.env.SMS_IR_API_KEY;
  const templateId = Number(process.env.SMS_IR_TEMPLATE_ID);
  const configured = email ? SMTP_HOST && SMTP_USER && SMTP_PASS && SMTP_FROM && port : key && templateId;
  if (!configured || !process.env.TOKEN_SECRET) {
    return res.status(503).json({ description: email ? 'ارسال ایمیل فعال نیست.' : 'سرویس پیامک فعال نیست.' });
  }
  if (!allowed('ip:' + req.ip, 20, 10 * minute) || !allowed(destination, 1, minute)
      || !allowed('hour:' + destination, 5, 60 * minute)) {
    return res.status(429).json({ description: 'تعداد درخواست‌ها زیاد است. کمی بعد دوباره تلاش کنید.' });
  }
  const code = String(randomInt(100000, 1000000));
  try {
    if (email) {
      const transport = nodemailer.createTransport({
        host: SMTP_HOST, port, secure: port === 465, requireTLS: true,
        auth: { user: SMTP_USER, pass: SMTP_PASS },
        connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
      });
      await transport.sendMail({
        from: SMTP_FROM, to: { address: email, name: '' },
        ...loginCode(code),
      });
    } else {
      const response = await fetch('https://api.sms.ir/v1/send/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': key },
        body: JSON.stringify({ mobile: phone, templateId, parameters: [{ name: 'CODE', value: code }] }),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok || (await response.json()).status !== 1) throw new Error('SMS failed');
    }
  } catch (error) {
    if (email && error.code === 'EAUTH') {
      console.error('SMTP authentication failed. Check SMTP_USER and SMTP_PASS.', error.responseCode);
      return res.status(503).json({ description: 'ارسال ایمیل در حال حاضر در دسترس نیست. لطفاً با پشتیبانی تماس بگیرید.' });
    }
    return res.status(502).json({ description: 'ارسال کد انجام نشد. یک دقیقه دیگر تلاش کنید.' });
  }
  pending.set(destination, { code, attempts: 5, expires: Date.now() + 2 * minute });
  res.json({ success: true });
});

router.post('/verify-code', async (req, res, next) => {
  const { phone, email } = req.address;
  const destination = email || phone;
  const { code } = req.body;
  const item = pending.get(destination);
  if (!item || item.expires <= Date.now() || item.code !== code) {
    if (item && --item.attempts <= 0) pending.delete(destination);
    return res.status(400).json({ description: 'کد تأیید اشتباه است یا اعتبار آن تمام شده است.' });
  }
  pending.delete(destination);
  try {
    let account = await User.findOne({ ...req.address, isDeleted: { $in: [true, false, null] } });
    if (!account) {
      // Legacy accounts require unique email and password fields.
      account = await User.create({
        phone, name: 'کاربر تکنوسرا',
        email: email || randomBytes(16).toString('hex') + '@phone.invalid',
        password: randomBytes(32).toString('hex'),
      });
    }
    if (account.isDeleted || account.status !== 'active' || account.role !== 'user') {
      return res.status(403).json({ description: 'امکان ورود به این حساب وجود ندارد.' });
    }
    const token = jwt.sign({ _id: String(account._id), role: 'user', sessionVersion: account.sessionVersion || 0 }, phoneSecret(), { expiresIn: '7d' });
    res.json({ accessToken: 'phone.' + token });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
