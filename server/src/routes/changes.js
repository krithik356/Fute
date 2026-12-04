const express = require('express');
const { z } = require('zod');
const { Change } = require('../models');
const { ROLES, DECISIONS, values } = require('../constants');
const { asyncHandler, toObjectId, notFound } = require('../lib/http');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

const decisionSchema = z.object({
  decision: z.enum(values(DECISIONS)),
  comment: z.string().trim().max(2000).default(''),
});

// Order matters: role (403) -> org-scoped lookup (404) -> input (400).
// PHASE 2 GUARD ONLY: the approval transaction itself is built in Phase 5.
router.post('/:id/decision', requireRole(ROLES.REVIEWER), asyncHandler(async (req, res) => {
  const id = toObjectId(req.params.id);
  const change = id && (await Change.findOne({ _id: id, orgId: req.user.orgId }).lean());
  if (!change) return notFound(res);
  decisionSchema.parse(req.body);
  res.status(501).json({ error: 'Approval logic arrives in Phase 5' });
}));

module.exports = router;
