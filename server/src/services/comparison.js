const mongoose = require('mongoose');
const env = require('../config/env');
const { Comparison, Change, DocumentVersion } = require('../models');
const { COMPARISON_STATUS: STATUS, CHANGE_STATUS } = require('../constants');
const { parseAiOutput, verifyEvidence } = require('../lib/aiOutput');
const ai = require('./ai');

// Never show provider errors to users (they can leak details). Full error goes to server logs.
function safeMessage(err) {
  if (/timeout/i.test(err.name)) return 'The AI request timed out. You can retry.';
  if (err.name === 'AiOutputError') return 'The AI returned an unusable answer. You can retry.';
  if (err.name === 'AiConfigError') return 'The AI service is not configured on the server.';
  return 'The AI service failed. You can retry.';
}

// A PROCESSING comparison older than this is assumed dead (crash/restart) and may be retried.
const staleBefore = () => new Date(Date.now() - (env.OPENAI_TIMEOUT_MS * 2 + 10000));

const loadChanges = (comparison) =>
  Change.find({ orgId: comparison.orgId, comparisonId: comparison._id }).sort({ createdAt: 1, _id: 1 }).lean();

// Atomically flip FAILED (or stale PROCESSING) -> PROCESSING. Only one caller can win, so a
// double-click or two tabs never run (and pay for) the same comparison twice.
const claim = (orgId, comparisonId) =>
  Comparison.findOneAndUpdate(
    {
      _id: comparisonId, orgId,
      $or: [{ status: STATUS.FAILED }, { status: STATUS.PROCESSING, updatedAt: { $lt: staleBefore() } }],
    },
    { $set: { status: STATUS.PROCESSING, error: null } },
    { new: true }
  );

// Runs the AI for a comparison this caller owns (status PROCESSING). Never throws for AI problems:
// it records FAILED with a safe message, so the comparison stays retryable.
async function run(comparison) {
  const { orgId, _id } = comparison;
  let usage = { input: 0, output: 0 };
  try {
    const [from, to] = await Promise.all([
      DocumentVersion.findOne({ _id: comparison.fromVersionId, orgId }).lean(),
      DocumentVersion.findOne({ _id: comparison.toVersionId, orgId }).lean(),
    ]);
    const result = await ai.compareDocuments({ oldText: from.content, newText: to.content });
    usage = result.usage;

    const changes = parseAiOutput(result.raw).map((c) => verifyEvidence(c, from.content, to.content));

    // Changes and READY status are saved together: no half-finished comparison.
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await Change.insertMany(
          changes.map((c) => ({ ...c, orgId, comparisonId: _id, status: CHANGE_STATUS.PENDING })),
          { session }
        );
        await Comparison.updateOne({ _id, orgId }, { status: STATUS.READY, error: null, tokenUsage: usage }, { session });
      });
    } finally {
      await session.endSession();
    }
  } catch (err) {
    if (err.usage) usage = err.usage;
    // Log the error TYPE only: provider messages can echo parts of credentials.
    console.error(`Comparison ${_id} failed: ${err.name}`);
    await Comparison.updateOne({ _id, orgId }, { status: STATUS.FAILED, error: safeMessage(err), tokenUsage: usage });
  }
  const done = await Comparison.findById(_id).lean();
  return { comparison: done, changes: done.status === STATUS.READY ? await loadChanges(done) : [] };
}

// Reuse a successful comparison; share an in-flight one; retry a failed one; otherwise start fresh.
async function requestComparison({ orgId, projectId, fromVersionId, toVersionId, userId }) {
  const key = { orgId, fromVersionId, toVersionId };
  let existing = await Comparison.findOne(key);

  if (!existing) {
    try {
      const created = await Comparison.create({ ...key, projectId, requestedBy: userId, status: STATUS.PROCESSING });
      return { ...(await run(created)), reused: false };
    } catch (err) {
      if (err.code !== 11000) throw err; // lost a race with a simultaneous request
      existing = await Comparison.findOne(key);
    }
  }

  if (existing.status === STATUS.READY) {
    return { comparison: existing.toObject(), changes: await loadChanges(existing), reused: true };
  }
  const claimed = await claim(orgId, existing._id);
  if (!claimed) return { comparison: existing.toObject(), changes: [], inProgress: true };
  return { ...(await run(claimed)), reused: false };
}

// Returns null when the comparison is READY or already running (so the route can answer 409).
async function retryComparison({ orgId, comparisonId }) {
  const claimed = await claim(orgId, comparisonId);
  return claimed ? run(claimed) : null;
}

module.exports = { requestComparison, retryComparison, loadChanges };
