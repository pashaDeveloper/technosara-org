const express = require("express");
const verify = require("../middleware/verifyAdmin.middleware");
const authorize = require("../middleware/authorize.middleware");
const gameController = require("../controllers/game.controller");

const router = express.Router();
const storyAssistant = require('../services/storyAssistant.service');
router.get('/story-assistant', verify, authorize('superAdmin', 'admin'), storyAssistant.targets);
router.post('/story-assistant', verify, authorize('superAdmin', 'admin'), storyAssistant.handler);
router.post('/story-assistant/generate', verify, authorize('superAdmin', 'admin'), require('../services/storyGenerator.service').handler);
router.post('/story-assistant/details', verify, authorize('superAdmin', 'admin'), require('../services/storyDetails.service').handler);
router.patch('/story-assistant/:id', verify, authorize('superAdmin', 'admin'), storyAssistant.apply);
router.post('/story-draft', verify, authorize('superAdmin', 'admin'), require('../services/gameStoryDraft.service').handler);
router.get('/xbox-download-titles', verify, authorize('superAdmin', 'admin'), async (req, res, next) => {
  const { title, productId } = req.query;
  if ((!title && !productId) || (title !== undefined && (typeof title !== 'string' || title.trim().length < 2 || title.length > 200)) ||
      (productId !== undefined && (typeof productId !== 'string' || !/^[A-Z0-9]{12}$/i.test(productId)))) return res.sendStatus(400);
  try {
    const normalize = value => String(value || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const query = normalize(title || '');
    const [search, bundle] = await Promise.allSettled([
      title ? require('../services/storeDescriptions.service').xboxTitleRows(title, fetch) : [],
      productId ? require('../services/xboxDownloads.service').bundleTitles(productId.toUpperCase()) : [],
    ]);
    if ((!title || search.status === 'rejected') && bundle.status === 'rejected') throw bundle.reason;
    if (search.status === 'rejected' && !bundle.value.length) throw search.reason;
    const candidates = (search.value || []).map(row => ({
      title: row.title, id: new URL(row.url).pathname.split('/').at(-1).toUpperCase(),
    })).filter(row => /^[A-Z0-9]{12}$/.test(row.id)).sort((a, b) =>
      Number(normalize(b.title).startsWith(query)) - Number(normalize(a.title).startsWith(query)));
    const results = [...new Map([...candidates, ...(bundle.value || [])].map(row => [row.id, row])).values()];
    res.json({ data: results.sort((a, b) => Number(Boolean(b.bundleId)) - Number(Boolean(a.bundleId))).slice(0, 20),
      partial: search.status === 'rejected' || bundle.status === 'rejected' });
  } catch (error) {
    error.status = 502;
    next(error);
  }
});
router.get('/playstation-downloads', verify, authorize('superAdmin', 'admin'), async (req, res, next) => {
  const { title, suggest } = req.query;
  if (typeof title !== 'string' || !title.trim() || title.length > 200) return res.sendStatus(400);
  try {
    const { downloads, dlc } = await require('../services/psxhub.service').lookup(title, fetch, { suggest: suggest === '1' });
    res.json({ data: [...downloads, ...dlc.flatMap(addon => addon.links.map(link => ({
      ...link, kind: 'dlc', title: addon.title, edition: addon.edition, platform: addon.platform, region: addon.region, gameCode: addon.gameCode, version: addon.version,
    })))] });
  } catch (error) {
    error.status = 502;
    next(error);
  }
});
router.get('/xbox-downloads', verify, authorize('superAdmin', 'admin'), async (req, res, next) => {
  const { productId, market = 'GB' } = req.query;
  const ids = typeof productId === 'string' ? [...new Set(productId.toUpperCase().split(','))] : [];
  if (!ids.length || ids.length > 20 || ids.some(id => !/^[A-Z0-9]{12}$/.test(id)) ||
      !['GB', 'US', 'all'].includes(market) || (market !== 'all' && ids.length !== 1)) {
    return res.sendStatus(400);
  }
  try {
    const downloads = require('../services/xboxDownloads.service');
    res.json({ data: await (market === 'all' ? downloads.lookupAll(ids) : downloads.lookup(ids[0], market)) });
  } catch (error) {
    if (error.provider) return res.status(502).json({ provider: error.provider });
    error.status = 502;
    next(error);
  }
});
router.get('/protagonists/:id/images', verify, authorize('superAdmin', 'admin'), async (req, res, next) => {
  const { id } = req.params;
  const { title } = req.query;
  if (!/^Q[1-9]\d{0,14}$/.test(id) || typeof title !== 'string' || title.length > 200) return res.sendStatus(400);
  try { res.json({ data: await require('../services/gameProtagonists.service').suggestions(id, title) }); }
  catch (error) { error.status = 502; next(error); }
});
router.get('/protagonists', verify, authorize('superAdmin', 'admin'), async (req, res, next) => {
  const { title } = req.query;
  if (typeof title !== 'string' || !title.trim() || title.length > 200) return res.sendStatus(400);
  try { res.json({ data: await require('../services/gameProtagonists.service').lookup(title) }); }
  catch (error) { error.status = 502; next(error); }
});
router.use('/missions/source', require('./gameMissions.route'));
router.get('/:id/resources', verify, authorize('superAdmin', 'admin'), async (req, res, next) => {
  try { res.json({ data: await require('../services/savedGameResources.service').read(req.params.id) }); }
  catch (error) { next(error); }
});
router.patch('/:id/autosave', verify, authorize('superAdmin', 'admin'), async (req, res, next) => {
  try { res.json({ data: await require('../services/gameAutosave.service').save(req.params.id, req.body) }); }
  catch (error) { next(error); }
});
router.post('/:id/recover', verify, authorize('superAdmin', 'admin'), async (req, res, next) => {
  try { res.json({ data: await require('../services/gameRecovery.service').recover(req.params.id) }); }
  catch (error) { next(error); }
});
router.get('/lookup', verify, authorize('superAdmin', 'admin'), async (req, res, next) => {
  try { res.json({ data: await require('../services/gameDraft.service').suggestions(req.query) }); } catch (error) { next(error); }
});
router.post('/lookup/:providerId', verify, authorize('superAdmin', 'admin'), async (req, res, next) => {
  try {
    const result = await require('../services/gameDraft.service').select(req.params.providerId, req.admin._id);
    if (result.local?.record) result.local.record = await require('../services/gameDraftCompletion.service').complete(result.local.record);
    if (result.local?.record) {
      const { record } = result.local;
      record.saved_resources = await require('../services/savedGameResources.service').read(record._id);
      record.protagonists = await require('../services/gameProtagonistRecords.service').read(record);
    }
    res.json(result);
  } catch (error) { next(error); }
});
router.post('/media/import', verify, authorize('superAdmin', 'admin'), async (req, res, next) => {
  try {
    const field = req.body.fieldName;
    const video = ['video', 'trailer', 'gameplay', 'micro_trailer'].includes(field);
    if (!video && !['gameplay_thumbnail', 'trailer_thumbnail', 'thumbnail', 'detail_banner', 'detail_poster', 'detail_gif', 'screenshot', 'cover', 'logo'].includes(field)) return res.status(400).json({ description: 'نوع رسانه معتبر نیست.' });
    if (!String(req.body.gameTitle || '').trim()) return res.status(400).json({ description: 'ابتدا نام بازی را وارد کنید.' });
    const remote = require('../services/remoteImage.service');
    const steamVideo = video ? require('../services/steamVideoDownload.service') : null;
    const url = req.body.url;
    const file = await (steamVideo?.steamStreamUrl(url) ? steamVideo.downloadSteamVideo(url)
      : video ? remote.downloadVideo(url) : remote.download(url));
    if (req.aborted || res.destroyed) return;
    req.files = { [field]: [file] };
    require('../middleware/upload.middleware')('games').fields([{ name: field, maxCount: 1 }])(req, res, next);
  } catch (error) { next(error); }
}, (req, res) => { req.commitUploads(); res.json({ acknowledgement: true, data: req.uploadedFiles }); });
router.post('/storage/source', verify, authorize('superAdmin', 'admin'), async (req, res, next) => {
  try { res.json({ data: await require('../services/gameStorage.service').read(req.body) }); }
  catch (error) { next(error); }
});
router.post('/media/upload', verify, authorize('superAdmin', 'admin'), require('../middleware/upload.middleware')('games').fields(['thumbnail', 'detail_banner', 'detail_gif', 'detail_poster', 'screenshot', 'cover', 'logo', 'video', 'trailer', 'gameplay', 'micro_trailer'].map(name => ({ name, maxCount: 1 }))), (req, res) => {
  req.commitUploads?.();
  res.json({ acknowledgement: true, data: req.uploadedFiles });
});
router.post('/media/video-source', verify, authorize('superAdmin', 'admin'), async (req, res, next) => {
  try { res.json({ data: await require('../services/gameVideoSources.service').read(req.body) }); }
  catch (error) { next(error); }
});
router.post('/media/screenshot-samples', verify, authorize('superAdmin', 'admin'), async (req, res, next) => {
  const urls = req.body?.urls;
  if (!Array.isArray(urls) || urls.length > 4 || urls.some(url => typeof url !== 'string')) {
    return res.sendStatus(400);
  }
  try {
    const { screenshotSample } = require('../utils/gameScreenshots');
    res.json({ data: await Promise.all(urls.map(screenshotSample)) });
  } catch (error) { next(error); }
});
router.post('/media/source', verify, authorize('superAdmin', 'admin'), async (req, res, next) => {
  try { res.json({ data: await require('../services/gameMedia.service').read(req.body) }); }
  catch (error) { next(error); }
});
router.post('/media/boxart', verify, authorize('superAdmin', 'admin'), async (req, res, next) => {
  try { res.json({ data: await require('../services/boxArt.service').read(req.body) }); }
  catch (error) { next(error); }
});
router.get('/capabilities', verify, authorize('superAdmin', 'admin'), (req, res) => res.json({ data: require('../utils/gameCapabilities').definitions }));
router.post('/capabilities/source', verify, authorize('superAdmin', 'admin'), async (req, res, next) => {
  try { res.json({ data: await require('../services/storeCapabilities.service').read(req.body) }); }
  catch (error) { next(error); }
});
const identity = async (req, res, next) => { try { await require('../utils/gameIdentity').validateGameIdentity(req.body, req.params.id); next(); } catch (error) { error.status ||= 400; next(error); } };

const trophyService = body => {
  if (body.provider === 'psn') return require('../services/psnTrophies.service');
  if (body.provider && !['platprices', 'openxbl'].includes(body.provider)) throw Object.assign(new Error('سرویس انتخاب‌شده معتبر نیست.'), { status: 400 });
  return require(body.provider === 'openxbl' ? '../services/openxblTrophies.service' : '../services/platpricesTrophies.service');
};
router.get('/trophies/status', verify, authorize('superAdmin', 'admin'), (req, res) => res.json({ data: { configured: Boolean(process.env.PSN_NPSSO?.trim() || process.env.PLATPRICES_API_KEY?.trim() || process.env.OPENXBL_API_KEY?.trim()), providers: { psn: Boolean(process.env.PSN_NPSSO?.trim()), platprices: Boolean(process.env.PLATPRICES_API_KEY?.trim()), openxbl: Boolean(process.env.OPENXBL_API_KEY?.trim()) } } }));
for (const action of ['candidates', 'preview']) router.post(`/trophies/${action}`, verify, authorize('superAdmin', 'admin'), async (req, res, next) => {
  try { res.json({ data: await trophyService(req.body)[action](req.body) }); } catch (error) { next(error); }
});
router.post('/:id/trophies/import', verify, authorize('superAdmin', 'admin'), async (req, res, next) => {
  try { res.json({ data: await trophyService(req.body).importTrophies(req.params.id, req.body, req.admin._id) }); }
  catch (error) { if (error.code === 11000) error.status = 409; next(error); }
});

router.post('/dlc/discover', verify, authorize('superAdmin', 'admin'), async (req, res, next) => {
  try { res.json({ data: await require('../services/consoleDlc.service').discoverDraft(req.body) }); }
  catch (error) { next(error); }
});
router.post('/dlc/preview', verify, authorize('superAdmin', 'admin'), async (req, res, next) => {
  try {
    const service = req.body.provider === 'steam' ? require('../services/steamDlc.service') : require('../services/consoleDlc.service');
    const { raw, ...data } = await service.previewOne(req.body);
    data.content = await require('../services/dlcLocalization.service').localizeDlc(data.content);
    res.json({ data });
  }
  catch (error) { next(error); }
});

router.post('/:id/dlc/discover', verify, authorize('superAdmin', 'admin'), async (req, res, next) => {
  try { res.json({ data: await require('../services/steamDlc.service').discover(req.params.id) }); }
  catch (error) { next(error); }
});
router.post('/:id/dlc/import', verify, authorize('superAdmin', 'admin'), async (req, res, next) => {
  try {
    const service = ['xbox', 'playstation'].includes(req.body.provider) ? require('../services/consoleDlc.service') : require('../services/steamDlc.service');
    res.json({ data: await service.importOne(req.params.id, req.body, req.admin._id) });
  }
  catch (error) { if (error.code === 11000) error.status = 409; next(error); }
});

router.post('/store-descriptions', verify, authorize('superAdmin', 'admin'), async (req, res, next) => {
  try {
    const service = require('../services/storeDescriptions.service');
    const data = req.body.suggest === true ? await service.suggestTitles(req.body.title, fetch, { includeSteam: req.body.includeSteam === true }) : await service.resolveDescription(req.body);
    res.json({ data });
  }
  catch (error) {
    if (error.status === 409 && error.candidates?.length) return res.status(409).json({ description: error.message, candidates: error.candidates });
    next(error);
  }
});

router.get(
  "/all",
  gameController.getGameOptions,
);
router.get('/image-preview', require('../services/gamePreview.service').serve);
const editions = require('../services/gameEditions.service');
router.post('/editions/discover', verify, authorize('superAdmin','admin'), editions.search);
router.get('/:id/editions', verify, authorize('superAdmin','admin'), editions.list);
router.post('/:id/editions', verify, authorize('superAdmin','admin'), editions.save);
router.get('/storefront', (req, res) => require('../services/game.service').getGames(req, res, { storefront: true }));
router.get('/storefront/filters', async (req, res, next) => {
  try { res.json({ data: await require('../services/game.service').getStorefrontFilters() }); }
  catch (error) { next(error); }
});
router.get(
  "/",
  gameController.getGames,
);
router.get("/:id/catalog", async (req, res, next) => {
  if (!require('mongoose').isObjectIdOrHexString(req.params.id)) return res.status(404).json({ message: 'Game not found' });
  try { res.json({ data: await require("../services/catalog.service").detail(req.params.id) }); }
  catch (error) { next(error); }
});
router.get(
  "/:id",
  gameController.getGame,
);
router.post(
  "/",
  verify,
  authorize("superAdmin", "admin"),
  identity,
  gameController.addGame,
);
router.patch(
  "/:id/publication-status",
  verify,
  authorize("superAdmin", "admin"),
  identity,
  async (req, res, next) => {
    try { await require('../services/game.service').updatePublicationStatus(req, res); }
    catch (error) { next(error); }
  },
);
router.patch(
  "/:id",
  verify,
  authorize("superAdmin", "admin"),
  identity,
  gameController.updateGame,
);
router.delete(
  "/:id",
  verify,
  authorize("superAdmin", "admin"),
  gameController.deleteGame,
);

module.exports = router;
