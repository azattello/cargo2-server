const mongoose = require('mongoose');

const Status = new mongoose.Schema({
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  statusNumber: { type: Number, require: true },
  statusText: { type: String, require: true },
  createdAt: { type: Date, default: Date.now }
})

// Уникальность порядка статусов в рамках одной компании
Status.index({ companyId: 1, statusNumber: 1 }, { unique: true });

module.exports = mongoose.model('Status', Status);
