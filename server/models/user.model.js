const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const validator = require('validator');
const baseSchema = require('./baseSchema.model');
const schema = new mongoose.Schema({
  ...baseSchema.obj,
  sessionVersion: { type: Number, default: 0 },
  avatar: { url: String },
  cart: { type: [{
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'RetailProduct', required: true },
    quantity: { type: Number, min: 1, required: true },
  }], select: false, default: undefined },
  accessChangedAt: Date,
  accessChangedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
  accessReason: String,
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },
  phone: { type: String, match: /^09[0-9]{9}$/ },
  email: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
    unique: true,
    validate: validator.isEmail
  },
  password: {
    type: String,
    required: true,
    select: false
  },
  role: {
    type: String,
    enum: ['user', 'admin'],
    default: 'user'
  },
  status: {
    type: String,
    enum: ['active', 'inactive'],
    default: 'active'
  }
}, {
  timestamps: true
});
schema.index({ phone: 1 }, {
  name: 'unique_user_phone',
  unique: true,
  partialFilterExpression: { phone: { $type: 'string' } },
});
schema.pre('save', async function () {
  if (this.isModified('password')) this.password = await bcrypt.hash(this.password, 12);
});
module.exports = mongoose.model('User', schema);
