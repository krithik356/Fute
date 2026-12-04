const mongoose = require('mongoose');
const { COMPARISON_STATUS, values } = require('../constants');

const { ObjectId } = mongoose.Schema.Types;

const comparisonSchema = new mongoose.Schema(
  {
    orgId: { type: ObjectId, ref: 'Organisation', required: true },
    projectId: { type: ObjectId, ref: 'Project', required: true },
    fromVersionId: { type: ObjectId, ref: 'DocumentVersion', required: true },
    toVersionId: { type: ObjectId, ref: 'DocumentVersion', required: true },
    status: { type: String, enum: values(COMPARISON_STATUS), default: COMPARISON_STATUS.PROCESSING },
    error: { type: String, default: null }, // safe, user-facing message only - never raw provider errors
    tokenUsage: {
      input: { type: Number, default: 0 },
      output: { type: Number, default: 0 },
    },
    requestedBy: { type: ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

comparisonSchema.index({ orgId: 1, projectId: 1 });
// Lookup used to reuse a successful comparison instead of paying for the AI call again.
comparisonSchema.index({ orgId: 1, fromVersionId: 1, toVersionId: 1, status: 1 });

module.exports = mongoose.model('Comparison', comparisonSchema);
