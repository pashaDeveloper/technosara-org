const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  kind: { type: String, enum: ['chat', 'ticket'], required: true },
  text: { type: String, trim: true, required: true, maxlength: 3000 },
}, { timestamps: true });

schema.index({ createdAt: -1, _id: -1 });
module.exports = mongoose.model('SupportMessage', schema);
