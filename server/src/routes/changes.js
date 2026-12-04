const express = require('express');
const { z } = require('zod');
const { Change, Organisation } = require('../models');
const { ROLES, DECISIONS, CHANGE_STATUS, CERTAINTY, values } = require('../constants');
const { asyncHandler, toObjectId, notFound, HttpError } = require('../lib/http');
const { requireAuth, requireRole } = require('../middleware/auth');
const { decideChange, describeChanges } = require('../services/review');

const router = express.Router();
router.use(requireAuth);

const listQuery = z.object({
  status: z.enum(values(CHANGE_STATUS)).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});

const decisionSchema = z.object({
  decision: z.enum(values(DECISIONS)),
  comment: z.string().trim().max(2000).default(''),
  // Approving a change whose evidence could not be verified needs an explicit confirmation.
  confirmUncertain: z.boolean().default(false),
});

// Reviewers decide; designers can follow what happened to their uploads. Marketing uses /api/feed.
router.get('/', requireRole(ROLES.REVIEWER, ROLES.DESIGNER), asyncHandler(async (req, res) => {
  const { status, limit } = listQuery.parse(req.query);
  const filter = { orgId: req.user.orgId, ...(status && { status }) };
  const changes = await Change.find(filter).sort({ createdAt: -1, _id: 1 }).limit(limit).lean();
  res.json({ changes: await describeChanges(req.user.orgId, changes) });
}));

// Order matters: role (403) -> org-scoped lookup (404) -> input (400) -> transaction (409 if not PENDING).
router.post('/:id/decision', requireRole(ROLES.REVIEWER), asyncHandler(async (req, res) => {
  const id = toObjectId(req.params.id);
  const change = id && (await Change.findOne({ _id: id, orgId: req.user.orgId }).select('certainty').lean());
  if (!change) return notFound(res);

  const { decision, comment, confirmUncertain } = decisionSchema.parse(req.body);
  if (decision === DECISIONS.APPROVED && change.certainty === CERTAINTY.UNCERTAIN && !confirmUncertain) {
    throw new HttpError(400, 'The evidence for this change could not be verified. Confirm that you checked the documents to approve it');
  }
  const org = await Organisation.findById(req.user.orgId).lean();
  if (org.approvalSettings?.requireComment && !comment) throw new HttpError(400, 'A comment is required');

  const result = await decideChange({
    orgId: req.user.orgId, changeId: id, reviewerId: req.user.id, decision, comment,
  });
  res.json({ change: result.change, decision: result.decision });
}));

module.exports = router;
