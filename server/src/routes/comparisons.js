const express = require('express');
const { z } = require('zod');
const { Comparison, DocumentVersion } = require('../models');
const { ROLES } = require('../constants');
const { asyncHandler, toObjectId, notFound, HttpError } = require('../lib/http');
const { requireAuth, requireRole } = require('../middleware/auth');
const loadProject = require('../middleware/loadProject');
const { aiLimiter } = require('../middleware/rateLimit');
const { requestComparison, retryComparison, loadChanges } = require('../services/comparison');

const READERS = [ROLES.DESIGNER, ROLES.REVIEWER];
const idString = z.string().regex(/^[0-9a-f]{24}$/i, 'Invalid id');
const createSchema = z.object({ fromVersionId: idString, toVersionId: idString });

const present = (c) => ({
  _id: c._id, projectId: c.projectId, status: c.status, error: c.error, tokenUsage: c.tokenUsage,
  createdAt: c.createdAt, updatedAt: c.updatedAt,
  fromVersionId: c.fromVersionId?._id || c.fromVersionId, fromVersionNo: c.fromVersionId?.versionNo,
  toVersionId: c.toVersionId?._id || c.toVersionId, toVersionNo: c.toVersionId?.versionNo,
});

// An AI failure is a 502 (the upstream failed), not a 500 (our bug). The record stays FAILED and retryable.
function reply(res, result) {
  const { comparison, changes, reused, inProgress } = result;
  if (inProgress) return res.status(202).json({ comparison: present(comparison), changes: [], message: 'A comparison for these versions is already running' });
  if (comparison.status === 'FAILED') return res.status(502).json({ error: comparison.error, comparison: present(comparison) });
  return res.status(reused ? 200 : 201).json({ comparison: present(comparison), changes, reused: !!reused });
}

// ---- /api/projects/:id/comparisons ----
const projectRouter = express.Router({ mergeParams: true });
projectRouter.use(requireAuth);

projectRouter.get('/', requireRole(...READERS), loadProject, asyncHandler(async (req, res) => {
  const list = await Comparison.find({ orgId: req.user.orgId, projectId: req.project._id })
    .sort({ createdAt: -1 })
    .populate('fromVersionId toVersionId', 'versionNo')
    .lean();
  res.json({ comparisons: list.map(present) });
}));

projectRouter.post('/', requireRole(...READERS), aiLimiter, loadProject, asyncHandler(async (req, res) => {
  const { fromVersionId, toVersionId } = createSchema.parse(req.body);
  if (fromVersionId === toVersionId) throw new HttpError(400, 'Choose two different versions');

  // Both versions must belong to this project in this organisation.
  const found = await DocumentVersion.countDocuments({
    _id: { $in: [fromVersionId, toVersionId] }, orgId: req.user.orgId, projectId: req.project._id,
  });
  if (found !== 2) return notFound(res);

  reply(res, await requestComparison({
    orgId: req.user.orgId, projectId: req.project._id, fromVersionId, toVersionId, userId: req.user.id,
  }));
}));

// ---- /api/comparisons/:id ----
const directRouter = express.Router();
directRouter.use(requireAuth);

async function loadComparison(req, res, next) {
  try {
    const id = toObjectId(req.params.id);
    const comparison = id && (await Comparison.findOne({ _id: id, orgId: req.user.orgId })
      .populate('fromVersionId toVersionId', 'versionNo').lean());
    if (!comparison) return notFound(res);
    req.comparison = comparison;
    next();
  } catch (err) {
    next(err);
  }
}

directRouter.get('/:id', requireRole(...READERS), loadComparison, asyncHandler(async (req, res) => {
  res.json({ comparison: present(req.comparison), changes: await loadChanges(req.comparison) });
}));

directRouter.post('/:id/retry', requireRole(...READERS), aiLimiter, loadComparison, asyncHandler(async (req, res) => {
  const result = await retryComparison({ orgId: req.user.orgId, comparisonId: req.comparison._id });
  if (!result) throw new HttpError(409, 'This comparison is not retryable (already completed or still running)');
  reply(res, result);
}));

module.exports = { projectRouter, directRouter };
