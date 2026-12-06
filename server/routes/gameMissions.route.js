const router = require('express').Router();
const verify = require('../middleware/verifyAdmin.middleware');
const authorize = require('../middleware/authorize.middleware');

router.get('/', verify, authorize('superAdmin', 'admin'), async (req, res, next) => {
  const page = req.query.page;
  if (typeof page !== 'string' || !page.trim() || page.length > 200) return res.sendStatus(400);
  const url = new URL('https://reddead.fandom.com/api.php');
  url.search = new URLSearchParams({ action: 'parse', page, prop: 'text', format: 'json', formatversion: '2' });
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(12000), redirect: 'error' });
    if (!response.ok) throw new Error('Red Dead Wiki unavailable');
    const { parse } = await response.json();
    if (typeof parse?.text !== 'string') return res.sendStatus(404);
    res.json({ data: parse.text });
  } catch (error) {
    error.status = 502;
    next(error);
  }
});
module.exports = router;
