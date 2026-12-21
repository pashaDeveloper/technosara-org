const Game = require('../models/game.model');
const gameDownloads = require('./gameDownload.service');
const { storeMissionImages, imageSource } = require('./gameMissionImages.service');
const characterRecords = require('./gameProtagonistRecords.service');
const fields = new Set(['missionSource', 'missions', 'status', 'release_date', 'official_website', 'developer_ids', 'publisher_ids', 'platform_ids', 'genre_ids', 'theme_ids', 'tags', 'game_mode_ids', 'game_series_ids', 'feature_ids', 'alternate_titles', 'short_description', 'description', 'storage_sizes', 'download_links', 'xbox_download_links', 'playstation_download_links', 'pc_requirements', 'platform_capabilities', 'capability_status', 'has_persian_subtitles', 'has_dubbing', 'has_game_pass', 'has_ps_plus', 'image', 'detail_banner', 'detail_banner_mirrored', 'detail_poster', 'detail_gif', 'screenshots', 'videos', 'gameplay', 'trailer', 'gameplay_videos', 'trailers', 'video_source_keys', 'micro_trailer', 'twitch_videos', 'platform_covers', 'cover_media_id', 'official_stores', 'console_api_stores', 'playstation_product_id', 'xbox_product_id', 'offers']);
async function save(id, input) {
  const existing = await Game.findById(id);
  if (!existing) throw Object.assign(new Error('Game not found'), { status: 404 });
  const body = Object.fromEntries(Object.entries(input).filter(([key]) => fields.has(key) || key === 'protagonists'));
  const downloads = gameDownloads.parse(body.download_links);
  delete body.download_links;
  const updates = {
    ...await require('../utils/gameClassifications').gameClassificationValues(body),
    ...require('../utils/gamebrainValues').gamebrainValues(body),
    ...require('../utils/gameTitles').alternateTitleValues(body),
    ...await require('../utils/gameCapabilities').capabilityValues({ ...body, ...(body.platform_capabilities !== undefined && body.platform_ids === undefined ? { platform_ids: existing.platform_ids } : {}) }, existing),
  };
  for (const field of ['missionSource', 'missions', 'status', 'release_date', 'official_website', 'developer_ids', 'publisher_ids', 'short_description', 'description', 'has_persian_subtitles', 'has_dubbing', 'has_game_pass', 'has_ps_plus', 'cover_media_id']) {
    if (Object.hasOwn(body, field)) updates[field] = body[field];
  }
  for (const field of ['developer_ids', 'publisher_ids']) if (updates[field] !== undefined) {
    const ids = updates[field];
    if (!Array.isArray(ids) || ids.some(value => !require('mongoose').isObjectIdOrHexString(value))) throw Object.assign(new Error('Invalid company IDs'), { status: 400 });
    if (ids.length && await require('../models/company.model').countDocuments({ _id: { $in: ids } }) !== new Set(ids).size) throw Object.assign(new Error('Company not found'), { status: 400 });
  }
  if (updates.screenshots !== undefined) {
    updates.screenshots = await require('../utils/gameScreenshots').filterScreenshots(updates.screenshots, existing.screenshots);
  }
  const candidate = new Game({ ...existing.toObject(), ...updates });
  const error = candidate.validateSync(Object.keys(updates));
  if (error) throw Object.assign(error, { status: 400 });
  if (updates.missions !== undefined) {
    updates.missions = await storeMissionImages(existing._id, candidate.toObject().missions);
  }
  const protagonists = await characterRecords.prepare(existing._id, body.protagonists);
  // Saving form progress must not finalize or publish an automatic draft.
  if (Object.keys(updates).length) await Game.updateOne({ _id: id }, { $set: updates }, { runValidators: true });
  await characterRecords.save(existing._id, protagonists);
  await gameDownloads.save(id, downloads);
  const pendingImages = updates.missions?.filter(row => imageSource(row?.imageUrl)).length;
  return { saved: true, ...(updates.missions !== undefined && { missions: updates.missions }),
    ...(pendingImages && { pendingImages }),
    ...(protagonists !== undefined && { protagonists }) };
}
module.exports = { save, fields };
