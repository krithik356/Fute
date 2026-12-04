const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

// One alert per approved change per affected department (not per person):
// anyone in that department with the right role sees it.
const alertSchema = new mongoose.Schema(
  {
    orgId: { type: ObjectId, ref: 'Organisation', required: true },
    changeId: { type: ObjectId, ref: 'Change', required: true },
    department: { type: String, required: true, trim: true },
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);

alertSchema.index({ orgId: 1, department: 1, read: 1, createdAt: -1 });
alertSchema.index({ orgId: 1, changeId: 1, department: 1 }, { unique: true });

module.exports = mongoose.model('Alert', alertSchema);
