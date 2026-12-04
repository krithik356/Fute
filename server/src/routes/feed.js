const express = require('express');
const { Change } = require('../models');
const { CHANGE_STATUS } = require('../constants');
const { asyncHandler } = require('../lib/http');
const { requireAuth } = require('../middleware/auth');
const { describeChanges } = require('../services/review');

const router = express.Router();
router.use(requireAuth);

// Only APPROVED changes appear here. `current` is the approved state per project field:
// the newest approved version wins (a later approval of an OLDER comparison cannot override it).
router.get('/', asyncHandler(async (req, res) => {
  const approved = await Change.find({ orgId: req.user.orgId, status: CHANGE_STATUS.APPROVED })
    .sort({ updatedAt: -1, _id: 1 }).limit(200).lean();
  const items = (await describeChanges(req.user.orgId, approved)).map((c) => ({
    ...c, approvedAt: c.decisions.at(-1)?.createdAt, approvedBy: c.decisions.at(-1)?.reviewerName,
  }));

  const best = new Map();
  for (const c of items) {
    const key = `${c.projectName}|${c.field.trim().toLowerCase()}`;
    const cur = best.get(key);
    const newer = !cur || (c.toVersionNo ?? 0) > (cur.toVersionNo ?? 0) ||
      ((c.toVersionNo ?? 0) === (cur.toVersionNo ?? 0) && new Date(c.approvedAt) > new Date(cur.approvedAt));
    if (newer) best.set(key, c);
  }
  const current = [...best.values()].map((c) => ({
    projectName: c.projectName, field: c.field, value: c.newValue, versionNo: c.toVersionNo, approvedAt: c.approvedAt,
  }));
  res.json({ items, current });
}));

module.exports = router;
