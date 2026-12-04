const mongoose = require('mongoose');
const immutable = require('./plugins/immutable');
const { DECISIONS, values } = require('../constants');

const { ObjectId } = mongoose.Schema.Types;

// Append-only audit trail: a decision is never edited or removed.
const decisionSchema = new mongoose.Schema(
  {
    orgId: { type: ObjectId, ref: 'Organisation', required: true, immutable: true },
    changeId: { type: ObjectId, ref: 'Change', required: true, immutable: true },
    reviewerId: { type: ObjectId, ref: 'User', required: true, immutable: true },
    decision: { type: String, enum: values(DECISIONS), required: true, immutable: true },
    comment: { type: String, default: '', trim: true, immutable: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

decisionSchema.index({ orgId: 1, changeId: 1, createdAt: 1 });
decisionSchema.plugin(immutable);

module.exports = mongoose.model('Decision', decisionSchema);
