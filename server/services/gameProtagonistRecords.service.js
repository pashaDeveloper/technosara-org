const Game = require('../models/game.model');
const GameProtagonists = require('../models/gameProtagonists.model');
const { storeImages } = require('./gameProtagonists.service');

async function prepare(id, protagonists) {
  if (protagonists === undefined) return;
  const record = new GameProtagonists({ _id: id, protagonists });
  const error = record.validateSync(['protagonists']);
  if (error) throw Object.assign(error, { status: 400 });
  return storeImages(id, record.toObject().protagonists);
}

async function save(id, protagonists) {
  if (protagonists === undefined) return;
  await GameProtagonists.updateOne({ _id: id }, { $set: { protagonists } }, { upsert: true, runValidators: true });
  await Game.collection.updateOne({ _id: id, protagonists: { $exists: true } }, { $unset: { protagonists: '' } });
}

async function read(game) {
  const { _id, protagonists: legacy } = game;
  if (legacy === undefined) return (await GameProtagonists.findById(_id).lean())?.protagonists;

  // An existing separate record, including an empty list, wins over the legacy data.
  const record = await GameProtagonists.findOneAndUpdate({ _id }, { $setOnInsert: { protagonists: legacy } }, { upsert: true, new: true }).lean();
  await Game.collection.updateOne({ _id, protagonists: legacy }, { $unset: { protagonists: '' } });
  return record.protagonists;
}

async function attachToList(games) {
  if (!games.length) return games;
  const records = await GameProtagonists.find({ _id: { $in: games.map(game => game._id) } }).lean();
  const byGame = new Map(records.map(record => [String(record._id), record]));
  return games.map(game => {
    const record = byGame.get(String(game._id));
    return record ? { ...game.toObject(), protagonists: record.protagonists } : game;
  });
}

module.exports = { prepare, save, read, attachToList };
