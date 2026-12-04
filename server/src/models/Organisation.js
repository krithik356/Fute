const mongoose = require('mongoose');

const organisationSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    branding: {
      primaryColor: { type: String, default: '#444444', match: /^#[0-9a-fA-F]{6}$/ },
      logoText: { type: String, default: '' },
      tagline: { type: String, default: '' },
    },
    approvalSettings: {
      requireComment: { type: Boolean, default: true },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Organisation', organisationSchema);
