const mongoose = require('mongoose');
const immutable = require('./plugins/immutable');

const { ObjectId } = mongoose.Schema.Types;

const documentVersionSchema = new mongoose.Schema(
  {
    orgId: { type: ObjectId, ref: 'Organisation', required: true, immutable: true },
    projectId: { type: ObjectId, ref: 'Project', required: true, immutable: true },
    versionNo: { type: Number, required: true, min: 1, immutable: true },
    filename: { type: String, required: true, immutable: true },
    content: { type: String, required: true, immutable: true },
    uploadedBy: { type: ObjectId, ref: 'User', required: true, immutable: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// Two concurrent uploads cannot both claim the same version number.
documentVersionSchema.index({ projectId: 1, versionNo: 1 }, { unique: true });
documentVersionSchema.index({ orgId: 1, projectId: 1 });
documentVersionSchema.plugin(immutable);

module.exports = mongoose.model('DocumentVersion', documentVersionSchema);
