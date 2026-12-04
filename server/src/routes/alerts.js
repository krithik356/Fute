const express = require('express');
const { Alert, Change } = require('../models');
const { asyncHandler, toObjectId, notFound } = require('../lib/http');
const { requireAuth } = require('../middleware/auth');
const { describeChanges } = require('../services/review');

const router = express.Router();
router.use(requireAuth);

// Alerts belong to a department inside an organisation: you see only your own department's.
const scope = (user) => ({ orgId: user.orgId, department: user.department });

router.get('/', asyncHandler(async (req, res) => {
  const alerts = await Alert.find(scope(req.user)).sort({ createdAt: -1, _id: 1 }).limit(100).lean();
  const changes = await Change.find({ _id: { $in: alerts.map((a) => a.changeId) }, orgId: req.user.orgId }).lean();
  const described = new Map((await describeChanges(req.user.orgId, changes)).map((c) => [String(c._id), c]));
  res.json({
    unread: alerts.filter((a) => !a.read).length,
    alerts: alerts.map((a) => ({
      _id: a._id, department: a.department, read: a.read, createdAt: a.createdAt, change: described.get(String(a.changeId)),
    })),
  });
}));

router.post('/:id/read', asyncHandler(async (req, res) => {
  const id = toObjectId(req.params.id);
  const alert = id && (await Alert.findOneAndUpdate({ _id: id, ...scope(req.user) }, { $set: { read: true } }, { new: true }).lean());
  if (!alert) return notFound(res);
  res.json({ alert: { _id: alert._id, read: alert.read } });
}));

module.exports = router;
