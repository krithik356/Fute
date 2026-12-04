const mongoose = require('mongoose');

const projectSchema = new mongoose.Schema(
  {
    orgId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organisation', required: true, index: true },
    name: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);
projectSchema.index({ orgId: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('Project', projectSchema);
