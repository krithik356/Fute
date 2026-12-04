const { Project } = require('../models');
const { toObjectId, notFound } = require('../lib/http');

// Loads :id as a project INSIDE the caller's organisation. Someone else's project is a 404.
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

module.exports = loadProject;
