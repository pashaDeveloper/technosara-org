const definitions = [
  ['single_player', 'تک‌نفره', 'mode', ['single_player', 'single-player']],
  ['online_multiplayer', 'چندنفرهٔ آنلاین', 'mode', ['online_multiplayer', 'online multi-player', 'online multiplayer']],
  ['local_multiplayer', 'چندنفرهٔ محلی', 'mode', ['local_multiplayer', 'local multi-player']],
  ['online_coop', 'همکاری آنلاین', 'mode', ['online_coop', 'online co-op']],
  ['local_coop', 'همکاری محلی', 'mode', ['local_coop', 'local co-op']],
  ['crossplay', 'بازی بین پلتفرمی', 'feature', ['crossplay', 'cross-platform multiplayer', 'cross-platform play']],
  ['cross_save', 'انتقال ذخیره بین پلتفرم‌ها', 'feature', ['cross_save', 'cross-save']],
  ['cloud_saves', 'ذخیرهٔ ابری', 'feature', ['cloud_saves', 'cloud saves', 'steam cloud']],
  ['achievements', 'تروفی و اچیومنت', 'feature', ['achievements', 'steam achievements', 'trophies']],
  ['hdr', 'HDR', 'platform', []],
  ['4k', '4K', 'platform', []],
  ['120fps', '۱۲۰ فریم بر ثانیه', 'platform', []],
  ['vr', 'واقعیت مجازی', 'platform', []],
  ['ray_tracing', 'رهگیری پرتو (Ray Tracing)', 'platform', []],
].map(([key, label, group, aliases]) => ({ key, label, group, aliases }));
const normalize = value => String(value || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const aliasesFor = item => [item.key, ...item.aliases].map(normalize);
const matches = (row, item) => [row.value, row.code, row.slug, row.name, row.name_en].some(value => value && aliasesFor(item).includes(normalize(value)));
const { gameModes } = require('../data/game-classifications.json');
function modeSlug(value) {
  return gameModes.find(mode => normalize(mode.slug) === normalize(value))?.slug ?? value;
}
const infer = source => Object.fromEntries(definitions.filter(item => item.group !== 'platform').filter(item => {
  const rows = item.group === 'mode' ? source.play_modes : source.tags;
  // A player count is evidence of local play, but is a separate catalog option.
  const sourceItem = item.key === 'local_multiplayer' ? { ...item, aliases: [...item.aliases, '4 player local'] } : item;
  return Array.isArray(rows) && rows.some(row => typeof row === 'string' ? aliasesFor(sourceItem).includes(normalize(row)) : matches(row, sourceItem));
}).map(item => [item.key, true]));
const invalid = () => Object.assign(new Error('اطلاعات قابلیت‌های بازی معتبر نیست.'), { status: 400 });
function parse(value) { try { return typeof value === 'string' ? JSON.parse(value) : value; } catch { throw invalid(); } }
function validateStates(value, group) {
  const states = parse(value);
  if (!states || typeof states !== 'object' || Array.isArray(states)) throw invalid();
  for (const [key, state] of Object.entries(states)) {
    if (!definitions.some(item => item.key === key && (group !== 'platform' || item.group === 'platform')) || ![true, false, null].includes(state)) throw invalid();
  }
  return Object.fromEntries(Object.entries(states).map(([key, state]) => [key, state === true]));
}
async function capabilityValues(body, existing = {}) {
  const values = {};
  if (body.capability_status !== undefined) values.capability_status = validateStates(body.capability_status, 'global');
  if (body.platform_capabilities !== undefined) {
    const rows = parse(body.platform_capabilities);
    const mongoose = require('mongoose');
    if (!Array.isArray(rows) || rows.length > 100 || new Set(rows.map(row => String(row?.platform_id))).size !== rows.length) throw invalid();
    if (body.platform_ids !== undefined) {
      const selected = parse(body.platform_ids);
      if (!Array.isArray(selected) || rows.some(row => !selected.map(String).includes(String(row?.platform_id)))) throw invalid();
    }
    const Platform = require('../models/platform.model');
    for (const row of rows) {
      if (!row || !mongoose.isObjectIdOrHexString(row.platform_id)) throw invalid();
      validateStates(row.status, 'platform');
    }
    if (rows.length && await Platform.countDocuments({ _id: { $in: rows.map(row => row.platform_id) } }) !== rows.length) throw invalid();
    values.platform_capabilities = rows.map(row => ({ platform_id: row.platform_id, status: validateStates(row.status, 'platform') }));
  }
  if (!Object.keys(values).length) return values;
  for (const [field, modelName, group] of [['game_mode_ids', 'gameMode', 'mode'], ['feature_ids', 'feature', 'feature']]) {
    const Model = require(`../models/${modelName}.model`);
    const rows = await Model.find({ isDeleted: false });
    const ids = new Set((parse(body[field] ?? existing[field] ?? []) || []).map(String));
    for (const item of definitions.filter(item => group === 'mode' ? item.group === group : item.group !== 'mode')) {
      const states = values.capability_status || existing.capability_status || {};
      const platforms = values.platform_capabilities || existing.platform_capabilities || [];
      const readState = status => status?.get?.(item.key) ?? status?.[item.key];
      let state = readState(states);
      if (state === undefined && item.group === 'platform' &&
          [...platforms, ...(existing.platform_capabilities || [])].some(row => readState(row.status) !== undefined)) {
        state = platforms.some(row => readState(row.status) === true);
      }
      if (state === undefined) continue;
      const found = rows.filter(row => matches(row, item));
      const identity = group === 'mode' ? 'slug' : 'code';
      const key = group === 'mode' ? modeSlug(item.key) : item.key;
      if (state === true && found.length > 1) {
        const rank = row => {
          if (row[identity] === key) return 0;
          if (row.value === item.key) return 1;
          if (ids.has(String(row._id))) return 2;
          return 3;
        };
        found.sort((a, b) => rank(a) - rank(b) || String(a._id).localeCompare(String(b._id)));
      }
      for (const row of found) ids.delete(String(row._id));
      if (state !== true) continue;
      let doc = found[0];
      if (!doc) {
        try { doc = await Model.findOneAndUpdate({ [identity]: key, isDeleted: false }, { $setOnInsert: { name: item.label, name_en: item.key, [identity]: key } }, { upsert: true, new: true, runValidators: true }); }
        catch (error) { if (error.code !== 11000) throw error; doc = await Model.findOne({ [identity]: key, isDeleted: false }); if (!doc) throw error; }
      }
      ids.add(String(doc._id));
    }
    values[field] = [...ids];
  }
  return values;
}
async function capabilityFilter(key) {
  if (!key) return {};
  if (['has_persian_subtitles', 'has_dubbing', 'has_game_pass', 'has_ps_plus'].includes(key)) return { [key]: true };
  const item = definitions.find(item => item.key === key);
  if (!item) throw invalid();
  const field = `capability_status.${key}`;
  const stored = { [field]: true };
  const previous = [];
  if (item.group === 'platform') previous.push({ [`platform_capabilities.status.${key}`]: true });
  const fieldName = item.group === 'mode' ? 'game_mode_ids' : 'feature_ids';
  const Model = item.group === 'mode' ? require('../models/gameMode.model') : require('../models/feature.model');
  const rows = await Model.find({ isDeleted: false });
  const ids = rows.filter(row => matches(row, item)).map(row => row._id);
  if (ids.length) previous.push({ [fieldName]: { $in: ids } });
  if (!previous.length) return stored;
  return { $and: [{ $or: [
    stored,
    ...previous.map(condition => ({ [field]: { $exists: false }, ...condition })),
  ] }] };
}
function catalogCapabilityStatus(game) {
  const status = { ...game.capability_status };
  for (const item of definitions) {
    if (typeof status[item.key] === 'boolean') continue;
    const platforms = item.group === 'platform' ? game.platform_capabilities || [] : [];
    const references = (item.group === 'mode' ? game.game_mode_ids : game.feature_ids) || [];
    if (platforms.some(row => row.status?.[item.key] === true) ||
        references.some(row => row && matches(row, item))) status[item.key] = true;
    else if (platforms.some(row => row.status?.[item.key] === false)) status[item.key] = false;
  }
  return status;
}

module.exports = { modeSlug, definitions, infer, validateStates, capabilityValues, matches, capabilityFilter, catalogCapabilityStatus };
