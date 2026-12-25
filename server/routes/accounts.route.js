// Mounted under /admin/accounts after the owner-only authorization middleware.
const router = require('express').Router();
const Admin = require('../models/admin.model');
const User = require('../models/user.model');

const fields = 'name email phone role status createdAt approvalReview.status approvalReview.reviewedAt accessChangedAt accessReason sessionVersion';
const filters = new Map([
  ['all', {}],
  ['active', { status: 'active' }],
  ['inactive', { status: 'inactive' }],
  ['unapproved', { role: { $ne: 'superAdmin' }, 'approvalReview.status': { $ne: 'approved' } }],
  ['approved', { 'approvalReview.status': 'approved' }],
]);

router.param('kind', (req, res, next, kind) => {
  req.accounts = kind === 'admins' ? Admin : kind === 'users' ? User : null;
  if (!req.accounts) return res.sendStatus(404);
  next();
});

router.get('/:kind', async (req, res, next) => {
  try {
    const { search = '', filter = 'all' } = req.query;
    if (!filters.has(filter) || typeof search !== 'string' || search.length > 100)
      return res.status(400).json({ description: 'فیلتر نامعتبر است.' });
    const page = Math.max(1, Math.min(100000, parseInt(req.query.page, 10) || 1));
    const limit = 10;
    const query = { isDeleted: { $ne: true }, ...filters.get(filter) };
    if (search.trim()) {
      const term = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = ['name', 'email', 'phone'].map(key => ({ [key]: term }));
    }
    const [rows, total] = await Promise.all([
      req.accounts.find(query).select(fields).sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit).limit(limit).lean(),
      req.accounts.countDocuments(query),
    ]);
    res.json({ rows: rows.map(row => ({
      ...row, email: row.email?.endsWith('@phone.invalid') ? '' : row.email,
      sessionVersion: row.sessionVersion || 0,
    })), total, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (error) { next(error); }
});

router.patch('/:kind/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { action, reason = '', name, version } = req.body || {};
    if (!/^[a-f\d]{24}$/i.test(id) || !Number.isSafeInteger(version) || version < 0 ||
        typeof reason !== 'string' || reason.length > 300)
      return res.status(400).json({ description: 'درخواست نامعتبر است.' });
    const query = { _id: id, isDeleted: { $ne: true },
      sessionVersion: version === 0 ? { $in: [null, 0] } : version };
    if (req.accounts === Admin) {
      if (id.toLowerCase() === String(req.admin._id)) return res.sendStatus(403);
      query.role = 'admin';
    }
    const now = new Date();
    const changes = {};
    const update = { $set: changes };
    switch (action) {
      case 'approve':
        query['approvalReview.status'] = { $ne: 'approved' };
        changes.approvalReview = { status: 'approved', reviewedBy: req.admin._id, reviewedAt: now };
        changes.status = 'active';
        break;
      case 'disable':
        query.status = 'active';
        changes.status = 'inactive';
        break;
      case 'enable':
        query.status = 'inactive';
        query['approvalReview.status'] = 'approved';
        changes.status = 'active';
        break;
      case 'signOut':
        query.status = 'active';
        break;
      case 'rename':
        if (typeof name !== 'string' || !name.trim() || name.trim().length > 100)
          return res.status(400).json({ description: 'نام معتبر وارد کنید.' });
        changes.name = name.trim();
        break;
      case 'archive':
        query.status = 'inactive';
        changes.isDeleted = true;
        changes.deletedAt = now;
        break;
      default:
        return res.status(400).json({ description: 'عملیات نامعتبر است.' });
    }
    if (action !== 'rename') {
      Object.assign(changes, { accessChangedAt: now, accessChangedBy: req.admin._id, accessReason: reason.trim() });
    }
    if (['disable', 'signOut', 'archive'].includes(action)) update.$inc = { sessionVersion: 1 };
    const result = await req.accounts.updateOne(query, update, { runValidators: true });
    if (!result.matchedCount) return res.status(409).json({ description: 'حساب تغییر کرده یا این عملیات مجاز نیست. فهرست را تازه کنید.' });
    res.json({ success: true });
  } catch (error) { next(error); }
});

module.exports = router;
