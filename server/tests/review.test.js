const mongoose = require('mongoose');
const { setup, teardown, loginAs } = require('./helpers');

let app, M, alpha, beta, project, reviewer, marketing, sales, designer, betaReviewer, counter = 10;

// Builds a READY comparison with PENDING changes straight in the database (AI is not under test here).
async function makeComparison(changeSpecs, { toVersionNo } = {}) {
  const n = toVersionNo || ++counter;
  const mk = (v) => M.DocumentVersion.create({
    orgId: alpha._id, projectId: project._id, versionNo: v, filename: `v${v}.txt`, content: 'x', uploadedBy: new mongoose.Types.ObjectId(),
  });
  const from = await mk(n * 100);
  const to = await mk(n * 100 + 1);
  const comparison = await M.Comparison.create({
    orgId: alpha._id, projectId: project._id, fromVersionId: from._id, toVersionId: to._id,
    requestedBy: new mongoose.Types.ObjectId(), status: 'READY',
  });
  const changes = await M.Change.insertMany(changeSpecs.map((s) => ({
    orgId: alpha._id, comparisonId: comparison._id, oldValue: 'a', newValue: 'b', department: 'Marketing',
    certainty: 'stated', suggestedAction: 'Do something', ...s,
  })));
  return { comparison, changes, toVersion: to };
}
const decide = (who, id, body) => who.post(`/api/changes/${id}/decision`, body);

beforeAll(async () => {
  app = await setup();
  M = require('../src/models');
  alpha = await M.Organisation.findOne({ slug: 'alpha' });
  beta = await M.Organisation.findOne({ slug: 'beta' });
  project = await M.Project.findOne({ orgId: alpha._id });
  [reviewer, marketing, sales, designer, betaReviewer] = await Promise.all(
    ['alphaReviewer', 'marketing', 'sales', 'designer', 'betaReviewer'].map((w) => loginAs(app, w))
  );
}, 120000);
afterAll(teardown);

describe('approving a change', () => {
  test('saves status, decision and alert; appears in the feed and alerts; history is visible', async () => {
    const { changes } = await makeComparison([{ field: 'Entrance facade', oldValue: 'limestone', newValue: 'terracotta' }]);
    const id = String(changes[0]._id);

    const res = await decide(reviewer, id, { decision: 'APPROVED', comment: 'Confirmed with architect' });
    expect(res.status).toBe(200);
    expect(res.body.change.status).toBe('APPROVED');

    const stored = await M.Change.findById(id);
    expect(stored.status).toBe('APPROVED');
    const decisions = await M.Decision.find({ changeId: id });
    expect(decisions).toHaveLength(1);
    expect(decisions[0]).toMatchObject({ decision: 'APPROVED', comment: 'Confirmed with architect' });
    expect(String(decisions[0].reviewerId)).toBe(String((await M.User.findOne({ email: 'reviewer@alpha.example.test' }))._id));
    const alerts = await M.Alert.find({ changeId: id });
    expect(alerts.map((a) => a.department)).toEqual(['Marketing']);

    const feed = (await marketing.agent.get('/api/feed')).body;
    expect(feed.items.some((i) => String(i._id) === id && i.approvedBy === 'Alpha Reviewer')).toBe(true);

    const inbox = (await marketing.agent.get('/api/alerts')).body;
    expect(inbox.alerts.some((a) => String(a.change._id) === id && a.read === false)).toBe(true);
    expect(inbox.unread).toBeGreaterThan(0);

    const history = (await reviewer.agent.get('/api/changes?status=APPROVED')).body.changes.find((c) => String(c._id) === id);
    expect(history.decisions[0]).toMatchObject({ decision: 'APPROVED', comment: 'Confirmed with architect', reviewerName: 'Alpha Reviewer' });
    expect(history.projectName).toBe('Project A');
  });

  test('alerts are routed by department: Sales change reaches Sales, not Marketing', async () => {
    const { changes } = await makeComparison([{ field: 'Sales gallery opening', department: 'Sales', newValue: '22 March 2027' }]);
    const id = String(changes[0]._id);
    await decide(reviewer, id, { decision: 'APPROVED', comment: 'ok' });
    const has = (body) => body.alerts.some((a) => String(a.change._id) === id);
    expect(has((await sales.agent.get('/api/alerts')).body)).toBe(true);
    expect(has((await marketing.agent.get('/api/alerts')).body)).toBe(false);
  });

  test('marking an alert read works for its own department only', async () => {
    const { changes } = await makeComparison([{ field: 'Clubhouse area', department: 'Marketing' }]);
    await decide(reviewer, String(changes[0]._id), { decision: 'APPROVED', comment: 'ok' });
    const alert = await M.Alert.findOne({ changeId: changes[0]._id });

    expect((await sales.post(`/api/alerts/${alert._id}/read`, {})).status).toBe(404); // other department
    expect((await betaReviewer.post(`/api/alerts/${alert._id}/read`, {})).status).toBe(404); // other organisation
    expect((await M.Alert.findById(alert._id)).read).toBe(false);
    expect((await marketing.post(`/api/alerts/${alert._id}/read`, {})).status).toBe(200);
    expect((await M.Alert.findById(alert._id)).read).toBe(true);
  });
});

describe('rejecting a change', () => {
  test('records the decision, creates no alert and keeps it out of the feed', async () => {
    const { changes } = await makeComparison([{ field: 'Apartment mix' }]);
    const id = String(changes[0]._id);
    const res = await decide(reviewer, id, { decision: 'REJECTED', comment: 'Not final' });
    expect(res.status).toBe(200);
    expect((await M.Change.findById(id)).status).toBe('REJECTED');
    expect(await M.Alert.countDocuments({ changeId: id })).toBe(0);
    const feed = (await marketing.agent.get('/api/feed')).body;
    expect(feed.items.some((i) => String(i._id) === id)).toBe(false);
  });
});

describe('only a PENDING change can be decided', () => {
  test('a second decision is 409 and adds nothing', async () => {
    const { changes } = await makeComparison([{ field: 'Facade' }]);
    const id = String(changes[0]._id);
    expect((await decide(reviewer, id, { decision: 'APPROVED', comment: 'ok' })).status).toBe(200);
    expect((await decide(reviewer, id, { decision: 'REJECTED', comment: 'changed my mind' })).status).toBe(409);
    expect((await decide(reviewer, id, { decision: 'APPROVED', comment: 'again' })).status).toBe(409);
    expect((await M.Change.findById(id)).status).toBe('APPROVED');
    expect(await M.Decision.countDocuments({ changeId: id })).toBe(1);
    expect(await M.Alert.countDocuments({ changeId: id })).toBe(1);
  });

  test('two simultaneous approvals: one wins, one decision, one alert', async () => {
    const { changes } = await makeComparison([{ field: 'Race' }]);
    const id = String(changes[0]._id);
    const second = await loginAs(app, 'alphaReviewer');
    const results = await Promise.all([
      decide(reviewer, id, { decision: 'APPROVED', comment: 'a' }),
      decide(second, id, { decision: 'APPROVED', comment: 'b' }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await M.Decision.countDocuments({ changeId: id })).toBe(1);
    expect(await M.Alert.countDocuments({ changeId: id })).toBe(1);
  });
});

describe('all-or-nothing', () => {
  test('if the alert cannot be saved, the change stays PENDING and no decision is kept', async () => {
    const { changes } = await makeComparison([{ field: 'Atomic' }]);
    const id = String(changes[0]._id);
    const spy = jest.spyOn(M.Alert, 'create').mockRejectedValueOnce(new Error('disk full'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const res = await decide(reviewer, id, { decision: 'APPROVED', comment: 'ok' });
    spy.mockRestore();
    console.error.mockRestore();

    expect(res.status).toBe(500);
    expect((await M.Change.findById(id)).status).toBe('PENDING');
    expect(await M.Decision.countDocuments({ changeId: id })).toBe(0);
    // and it can still be decided afterwards
    expect((await decide(reviewer, id, { decision: 'APPROVED', comment: 'ok' })).status).toBe(200);
  });
});

describe('input and permission checks', () => {
  test('comment is required (org setting); bad decision value is rejected; nothing changes', async () => {
    const { changes } = await makeComparison([{ field: 'Validation' }]);
    const id = String(changes[0]._id);
    expect((await decide(reviewer, id, { decision: 'APPROVED' })).status).toBe(400);
    expect((await decide(reviewer, id, { decision: 'APPROVED', comment: '   ' })).status).toBe(400);
    expect((await decide(reviewer, id, { decision: 'PENDING', comment: 'x' })).status).toBe(400);
    expect((await decide(reviewer, id, { decision: 'MAYBE', comment: 'x' })).status).toBe(400);
    expect((await M.Change.findById(id)).status).toBe('PENDING');
    expect(await M.Decision.countDocuments({ changeId: id })).toBe(0);
  });

  test('approving an UNCERTAIN change needs explicit confirmation; rejecting does not', async () => {
    const { changes } = await makeComparison([{ field: 'Doubtful', certainty: 'uncertain' }, { field: 'Doubtful 2', certainty: 'uncertain' }]);
    const [a, b] = changes.map((c) => String(c._id));
    expect((await decide(reviewer, a, { decision: 'APPROVED', comment: 'ok' })).status).toBe(400);
    expect((await M.Change.findById(a)).status).toBe('PENDING');
    expect((await decide(reviewer, a, { decision: 'APPROVED', comment: 'ok', confirmUncertain: true })).status).toBe(200);
    expect((await decide(reviewer, b, { decision: 'REJECTED', comment: 'cannot verify' })).status).toBe(200);
  });

  test('Marketing, Sales and Designer cannot decide (403); nothing changes', async () => {
    const { changes } = await makeComparison([{ field: 'Roles' }]);
    const id = String(changes[0]._id);
    for (const who of [marketing, sales, designer]) {
      expect((await decide(who, id, { decision: 'APPROVED', comment: 'x' })).status).toBe(403);
    }
    expect((await M.Change.findById(id)).status).toBe('PENDING');
  });

  test('Beta Reviewer gets 404 deciding an Alpha change; nothing changes', async () => {
    const { changes } = await makeComparison([{ field: 'Tenant' }]);
    const id = String(changes[0]._id);
    expect((await decide(betaReviewer, id, { decision: 'APPROVED', comment: 'x' })).status).toBe(404);
    expect((await M.Change.findById(id)).status).toBe('PENDING');
    expect(await M.Decision.countDocuments({ changeId: id })).toBe(0);
  });

  test('a client cannot choose the organisation, status or reviewer in the body', async () => {
    const { changes } = await makeComparison([{ field: 'Mass assignment' }]);
    const id = String(changes[0]._id);
    await decide(reviewer, id, { decision: 'REJECTED', comment: 'x', orgId: String(beta._id), status: 'APPROVED', reviewerId: String(new mongoose.Types.ObjectId()) });
    const d = await M.Decision.findOne({ changeId: id });
    expect(String(d.orgId)).toBe(String(alpha._id));
    expect(d.decision).toBe('REJECTED');
    expect((await M.Change.findById(id)).status).toBe('REJECTED');
  });
});

describe('listing, feed and isolation', () => {
  test('status filter works, bad filter is 400, Marketing is 403', async () => {
    await makeComparison([{ field: 'Filter me' }]);
    const pending = (await reviewer.agent.get('/api/changes?status=PENDING')).body.changes;
    expect(pending.length).toBeGreaterThan(0);
    expect(pending.every((c) => c.status === 'PENDING')).toBe(true);
    expect((await reviewer.agent.get('/api/changes?status=DONE')).status).toBe(400);
    expect((await marketing.agent.get('/api/changes')).status).toBe(403);
  });

  test('Beta sees none of Alpha: changes, feed and alerts are empty', async () => {
    expect((await betaReviewer.agent.get('/api/changes')).body.changes).toEqual([]);
    const feed = (await betaReviewer.agent.get('/api/feed')).body;
    expect(feed.items).toEqual([]);
    expect(feed.current).toEqual([]);
    expect((await betaReviewer.agent.get('/api/alerts')).body.alerts).toEqual([]);
  });

  test('"current" only uses approved changes, and the newest version wins', async () => {
    const newer = await makeComparison([{ field: 'Roof colour', newValue: 'green' }], { toVersionNo: 90 });
    const older = await makeComparison([{ field: 'Roof colour', newValue: 'red' }], { toVersionNo: 80 });
    const pendingOnly = await makeComparison([{ field: 'Roof colour', newValue: 'blue' }], { toVersionNo: 95 });

    await decide(reviewer, String(newer.changes[0]._id), { decision: 'APPROVED', comment: 'ok' });
    await decide(reviewer, String(older.changes[0]._id), { decision: 'APPROVED', comment: 'ok' }); // approved LATER, but older version
    const { current } = (await marketing.agent.get('/api/feed')).body;
    const roof = current.filter((c) => c.field === 'Roof colour');
    expect(roof).toHaveLength(1);
    expect(roof[0].value).toBe('green'); // pending 'blue' ignored, older 'red' does not override
    expect((await M.Change.findById(pendingOnly.changes[0]._id)).status).toBe('PENDING');
  });
});
