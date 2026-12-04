const mongoose = require('mongoose');
const { Change, Decision, Alert, Comparison } = require('../models');
const { CHANGE_STATUS, DECISIONS } = require('../constants');
const { HttpError } = require('../lib/http');

// Approve or reject ONE pending change. The status flip, the Decision record and the Alert are
// saved in a single transaction: either all happen or none do.
async function decideChange({ orgId, changeId, reviewerId, decision, comment }) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      // The filter `status: PENDING` is the guard: if two reviewers click at once, only one
      // update matches. The loser gets null here and aborts, leaving no stray Decision or Alert.
      const change = await Change.findOneAndUpdate(
        { _id: changeId, orgId, status: CHANGE_STATUS.PENDING },
        { $set: { status: decision } },
        { new: true, session }
      );
      if (!change) throw new HttpError(409, 'This change has already been decided');

      const [saved] = await Decision.create([{ orgId, changeId, reviewerId, decision, comment }], { session });
      if (decision === DECISIONS.APPROVED) {
        await Alert.create([{ orgId, changeId, department: change.department }], { session });
      }
      result = { change, decision: saved };
    });
    return result;
  } finally {
    await session.endSession();
  }
}

// Adds what the screens need to each change: project, versions compared, and decision history.
async function describeChanges(orgId, changes) {
  if (changes.length === 0) return [];
  const comparisonIds = [...new Set(changes.map((c) => String(c.comparisonId)))];
  const [comparisons, decisions] = await Promise.all([
    Comparison.find({ _id: { $in: comparisonIds }, orgId })
      .populate('fromVersionId toVersionId', 'versionNo').populate('projectId', 'name').lean(),
    Decision.find({ orgId, changeId: { $in: changes.map((c) => c._id) } })
      .sort({ createdAt: 1 }).populate('reviewerId', 'name').lean(),
  ]);
  const byComparison = new Map(comparisons.map((c) => [String(c._id), c]));
  const history = new Map();
  for (const d of decisions) {
    const key = String(d.changeId);
    history.set(key, [...(history.get(key) || []), {
      decision: d.decision, comment: d.comment, reviewerName: d.reviewerId?.name || 'Unknown', createdAt: d.createdAt,
    }]);
  }
  return changes.map((c) => {
    const comp = byComparison.get(String(c.comparisonId));
    return {
      ...c,
      projectName: comp?.projectId?.name || 'Unknown project',
      fromVersionNo: comp?.fromVersionId?.versionNo,
      toVersionNo: comp?.toVersionId?.versionNo,
      decisions: history.get(String(c._id)) || [],
    };
  });
}

module.exports = { decideChange, describeChanges };
