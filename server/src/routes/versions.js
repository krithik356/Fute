const express = require('express');
const multer = require('multer');
const env = require('../config/env');
const { Project, DocumentVersion } = require('../models');
const { ROLES } = require('../constants');
const { asyncHandler, toObjectId, notFound, HttpError } = require('../lib/http');
const { extractText, safeFilename } = require('../lib/extractText');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router({ mergeParams: true }); // gives us :id from /api/projects/:id/versions
router.use(requireAuth);

// Role is checked first (403), then the project is looked up inside the caller's organisation (404).
async function loadProject(req, res, next) {
  try {
    const id = toObjectId(req.params.id);
    const project = id && (await Project.findOne({ _id: id, orgId: req.user.orgId }).lean());
    if (!project) return notFound(res);
    req.project = project;
    next();
  } catch (err) {
    next(err);
  }
}

// Files are held in memory only (never written to disk), one file per request, size-capped.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 1, fields: 0 },
}).single('file');

function parseUpload(req, res, next) {
  upload(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') return next(new HttpError(413, `File is too large (max ${env.MAX_UPLOAD_MB} MB)`));
    return next(new HttpError(400, 'Invalid upload. Send one file in the "file" field'));
  });
}

const present = (v, uploaderName) => ({
  _id: v._id, projectId: v.projectId, versionNo: v.versionNo, filename: v.filename,
  content: v.content, uploadedBy: { name: uploaderName }, createdAt: v.createdAt,
});

router.get('/', requireRole(ROLES.DESIGNER, ROLES.REVIEWER), loadProject, asyncHandler(async (req, res) => {
  const versions = await DocumentVersion.find({ orgId: req.user.orgId, projectId: req.project._id })
    .sort({ versionNo: -1 })
    .populate('uploadedBy', 'name')
    .lean();
  res.json({ versions: versions.map((v) => present(v, v.uploadedBy?.name || 'Unknown')) });
}));

router.post('/', requireRole(ROLES.DESIGNER), loadProject, parseUpload, asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'No file uploaded');
  const content = await extractText(req.file.buffer, req.file.originalname);
  const filename = safeFilename(req.file.originalname);

  // versionNo = latest + 1. If two uploads race, the unique index (projectId + versionNo) rejects
  // the loser (E11000) and we retry with the next number. Existing versions are never touched.
  for (let attempt = 0; attempt < 5; attempt++) {
    const latest = await DocumentVersion.findOne({ orgId: req.user.orgId, projectId: req.project._id })
      .sort({ versionNo: -1 }).select('versionNo').lean();
    try {
      const version = await DocumentVersion.create({
        orgId: req.user.orgId, projectId: req.project._id, versionNo: (latest?.versionNo || 0) + 1,
        filename, content, uploadedBy: req.user.id,
      });
      return res.status(201).json({ version: present(version, req.user.name) });
    } catch (err) {
      if (err.code !== 11000) throw err;
    }
  }
  throw new HttpError(409, 'Several uploads happened at once. Please try again');
}));

module.exports = router;
