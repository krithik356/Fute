const express = require('express');
const { Project } = require('../models');
const { asyncHandler, toObjectId, notFound } = require('../lib/http');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

// orgId always comes from the session (req.user), never from query, body or params.
router.get('/', asyncHandler(async (req, res) => {
  const projects = await Project.find({ orgId: req.user.orgId }).sort({ name: 1 }).lean();
  res.json({ projects });
}));

// Another organisation's project is indistinguishable from one that does not exist: 404.
router.get('/:id', asyncHandler(async (req, res) => {
  const id = toObjectId(req.params.id);
  const project = id && (await Project.findOne({ _id: id, orgId: req.user.orgId }).lean());
  if (!project) return notFound(res);
  res.json({ project });
}));

module.exports = router;
