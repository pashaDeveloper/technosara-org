const mongoose = require('mongoose');
const { storedImageUrl } = require('../utils/gameCharacterImageSources');

const character = new mongoose.Schema({
  id: { type: String, required: true, match: /^(?:Q[1-9]\d*|roster-[a-f0-9]{24}|manual-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/ },
  name: { type: String, required: true, maxlength: 300 },
  description: { type: String, maxlength: 2000 },
  description_fa: { type: String, maxlength: 2000 },
  role: { type: String, enum: ['protagonist', 'antagonist', 'supporting', 'character'], default: 'protagonist' },
  imageUrl: { type: String, maxlength: 2000, match: storedImageUrl },
  imageSourceUrl: { type: String, maxlength: 2000 },
}, { _id: false });

const schema = new mongoose.Schema({
  _id: { type: mongoose.Schema.Types.ObjectId, ref: 'Game', required: true },
  protagonists: { type: [character], default: undefined },
}, { timestamps: true });

module.exports = mongoose.model('GameProtagonists', schema, 'gameprotagonists');
