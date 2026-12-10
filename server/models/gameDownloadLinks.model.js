const mongoose = require('mongoose');

const link = new mongoose.Schema({
  platform_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Platform' },
  platform: { type: String, required: true, maxlength: 160 },
  url: { type: String, required: true, maxlength: 4000, validate: value => {
    if (!URL.canParse(value)) return false;
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password;
  } },
  bytes: { type: Number, min: 1, validate: Number.isSafeInteger },
  region: String,
  filename: String,
  kind: { type: String, enum: ['base', 'latest', 'dlc'] },
  title: String,
  version: String,
  gameCode: String,
  partNumber: { type: Number, min: 0 },
  hash: String,
  sourceSize: Number,
  sourcePieceId: Number,
  provider: { type: String, enum: ['manual', 'psxhub', 'skydevil'] },
}, { _id: false });

const schema = new mongoose.Schema({
  game_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Game', required: true },
  content_id: { type: mongoose.Schema.Types.ObjectId, ref: 'GameContent', default: null },
  links: [link],
}, { timestamps: true });
schema.index({ game_id: 1, content_id: 1 }, { unique: true });

module.exports = mongoose.model('GameDownloadLinks', schema, 'gamedownloads');
