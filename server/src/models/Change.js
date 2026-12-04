const mongoose = require('mongoose');
const { CHANGE_STATUS, CERTAINTY, values } = require('../constants');

const { ObjectId } = mongoose.Schema.Types;

const changeSchema = new mongoose.Schema(
  {
    orgId: { type: ObjectId, ref: 'Organisation', required: true },
    comparisonId: { type: ObjectId, ref: 'Comparison', required: true },
    field: { type: String, required: true, trim: true },
    oldValue: { type: String, default: '' },
    newValue: { type: String, default: '' },
    oldEvidence: { type: String, default: '' }, // quote from the old version
    newEvidence: { type: String, default: '' }, // quote from the new version
    department: { type: String, required: true, trim: true }, // who is affected, e.g. Marketing
    suggestedAction: { type: String, default: '' },
    certainty: { type: String, enum: values(CERTAINTY), required: true },
    status: { type: String, enum: values(CHANGE_STATUS), default: CHANGE_STATUS.PENDING },
  },
  { timestamps: true }
);

changeSchema.index({ orgId: 1, status: 1, createdAt: -1 });
changeSchema.index({ orgId: 1, comparisonId: 1 });

module.exports = mongoose.model('Change', changeSchema);
