// The OpenAI call is replaced by a mock: tests are free, fast and deterministic.
jest.mock('../src/services/ai', () => ({ compareDocuments: jest.fn() }));

const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { setup, teardown, loginAs } = require('./helpers');

const sample = (n) => fs.readFileSync(path.join(__dirname, '../../sample-data', n), 'utf8').trim();
const V1 = sample('alpha-project-a-v1.txt');
const V2 = sample('alpha-project-a-v2.txt');

const change = (field, o, n, extra = {}) => ({
  field, oldValue: o, newValue: n, oldEvidence: `${field}: ${o}`, newEvidence: `${field}: ${n}`,
  department: 'Marketing', suggestedAction: `Update ${field}`, certainty: 'stated', ...extra,
});
const THREE = [
  change('Entrance facade', 'limestone', 'terracotta'),
  change('Clubhouse area', '1,200 sqm', '1,350 sqm'),
  change('Sales gallery opening', '15 March 2027', '22 March 2027', { department: 'Sales' }),
];
const aiReturns = (changes, usage = { input: 120, output: 80 }) => ({ raw: JSON.stringify({ changes }), usage });

let app, ai, alpha, project, designer, reviewer, projectUrl;

// Each test gets its own fresh pair of versions, so tests never share a comparison.
async function newPair() {
  const { DocumentVersion } = require('../src/models');
  const last = await DocumentVersion.findOne({ projectId: project._id }).sort({ versionNo: -1 });
  const mk = (n, text) => DocumentVersion.create({
    orgId: alpha._id, projectId: project._id, versionNo: n, filename: `v${n}.txt`, content: text, uploadedBy: last.uploadedBy,
  });
  const a = await mk(last.versionNo + 1, V1);
  const b = await mk(last.versionNo + 2, V2);
  return { fromVersionId: String(a._id), toVersionId: String(b._id) };
}

beforeAll(async () => {
  app = await setup();
  ai = require('../src/services/ai');
  const { Organisation, Project } = require('../src/models');
  alpha = await Organisation.findOne({ slug: 'alpha' });
  project = await Project.findOne({ orgId: alpha._id });
  projectUrl = `/api/projects/${project._id}/comparisons`;
  designer = await loginAs(app, 'designer');
  reviewer = await loginAs(app, 'alphaReviewer');
}, 120000);
afterAll(teardown);
beforeEach(() => ai.compareDocuments.mockReset());

describe('creating a comparison', () => {
  test('Alpha v1 -> v2 yields the three expected changes, all PENDING and verified', async () => {
    ai.compareDocuments.mockResolvedValue(aiReturns(THREE));
    const res = await designer.post(projectUrl, await newPair());
    expect(res.status).toBe(201);
    expect(res.body.comparison.status).toBe('READY');
    expect(res.body.comparison.tokenUsage).toEqual({ input: 120, output: 80 });
    expect(res.body.changes.map((c) => c.field)).toEqual(['Entrance facade', 'Clubhouse area', 'Sales gallery opening']);
    expect(res.body.changes.every((c) => c.status === 'PENDING' && c.certainty === 'stated')).toBe(true);
    // the model was given the real document text, not ids
    expect(ai.compareDocuments).toHaveBeenCalledWith({ oldText: V1, newText: V2 });
  });

  test('a quote that is not in the document is saved as uncertain', async () => {
    ai.compareDocuments.mockResolvedValue(aiReturns([change('Entrance facade', 'limestone', 'terracotta', { newEvidence: 'Facade will be gold plated' })]));
    const res = await designer.post(projectUrl, await newPair());
    expect(res.body.changes[0].certainty).toBe('uncertain');
  });

  test('a successful comparison is reused: second request makes no AI call', async () => {
    const pair = await newPair();
    ai.compareDocuments.mockResolvedValue(aiReturns(THREE));
    await designer.post(projectUrl, pair);
    const again = await reviewer.post(projectUrl, pair);
    expect(again.status).toBe(200);
    expect(again.body.reused).toBe(true);
    expect(again.body.changes).toHaveLength(3);
    expect(ai.compareDocuments).toHaveBeenCalledTimes(1);
  });

  test('two simultaneous requests for the same pair cost one AI call', async () => {
    const pair = await newPair();
    ai.compareDocuments.mockImplementation(async () => { await new Promise((r) => setTimeout(r, 150)); return aiReturns(THREE); });
    const [a, b] = await Promise.all([designer.post(projectUrl, pair), reviewer.post(projectUrl, pair)]);
    expect([a.status, b.status].sort()).toEqual([201, 202]);
    expect(ai.compareDocuments).toHaveBeenCalledTimes(1);
  });

  test('same version twice, or a malformed id, is 400', async () => {
    const { fromVersionId } = await newPair();
    expect((await designer.post(projectUrl, { fromVersionId, toVersionId: fromVersionId })).status).toBe(400);
    expect((await designer.post(projectUrl, { fromVersionId, toVersionId: 'abc' })).status).toBe(400);
  });
});

describe('invalid AI output / failures keep the comparison retryable', () => {
  const failThenSucceed = async (firstFailure, expectedError) => {
    const pair = await newPair();
    ai.compareDocuments.mockImplementationOnce(firstFailure);
    const failed = await designer.post(projectUrl, pair);
    expect(failed.status).toBe(502);
    expect(failed.body.error).toMatch(expectedError);
    const id = failed.body.comparison._id;

    const { Comparison, Change } = require('../src/models');
    const stored = await Comparison.findById(id).lean();
    expect(stored.status).toBe('FAILED');
    expect(await Change.countDocuments({ comparisonId: id })).toBe(0); // nothing half-saved

    ai.compareDocuments.mockResolvedValue(aiReturns(THREE));
    const retried = await designer.post(`/api/comparisons/${id}/retry`, {});
    expect(retried.status).toBe(201);
    expect(retried.body.comparison.status).toBe('READY');
    expect(retried.body.changes).toHaveLength(3);
    expect(await Change.countDocuments({ comparisonId: id })).toBe(3);
    return failed;
  };

  test('non-JSON AI output -> FAILED with a safe message, then retry succeeds', async () => {
    const failed = await failThenSucceed(async () => ({ raw: 'Sorry, I cannot do that. SECRET-DETAIL', usage: { input: 50, output: 5 } }), /unusable answer/);
    expect(JSON.stringify(failed.body)).not.toMatch(/SECRET-DETAIL/); // raw model text never reaches the client
    expect(failed.body.comparison.tokenUsage).toEqual({ input: 50, output: 5 }); // cost still recorded
  });

  test('schema-invalid output (bad certainty, extra key) is rejected', async () => {
    await failThenSucceed(async () => aiReturns([{ ...THREE[0], certainty: 'definitely', approved: true }]), /unusable answer/);
  });

  test('a timeout -> FAILED "timed out", then retry succeeds', async () => {
    await failThenSucceed(async () => { throw Object.assign(new Error('Request timed out. at https://api.openai.com key=sk-LEAK'), { name: 'APIConnectionTimeoutError' }); }, /timed out/);
  });

  test('provider errors never leak details', async () => {
    const pair = await newPair();
    ai.compareDocuments.mockRejectedValue(new Error('401 Incorrect API key provided: sk-LEAK'));
    const res = await designer.post(projectUrl, pair);
    expect(res.status).toBe(502);
    expect(JSON.stringify(res.body)).not.toMatch(/sk-LEAK|API key/);
  });

  test('posting the same pair again after a failure also retries it', async () => {
    const pair = await newPair();
    ai.compareDocuments.mockRejectedValueOnce(new Error('boom'));
    expect((await designer.post(projectUrl, pair)).status).toBe(502);
    ai.compareDocuments.mockResolvedValue(aiReturns(THREE));
    expect((await designer.post(projectUrl, pair)).status).toBe(201);
  });

  test('retrying a READY comparison is 409 and costs nothing', async () => {
    ai.compareDocuments.mockResolvedValue(aiReturns(THREE));
    const ok = await designer.post(projectUrl, await newPair());
    ai.compareDocuments.mockClear();
    expect((await designer.post(`/api/comparisons/${ok.body.comparison._id}/retry`, {})).status).toBe(409);
    expect(ai.compareDocuments).not.toHaveBeenCalled();
  });

  test('a comparison stuck in PROCESSING (crash) becomes retryable once stale', async () => {
    const pair = await newPair();
    const { Comparison } = require('../src/models');
    const stuck = await Comparison.create({
      orgId: alpha._id, projectId: project._id, ...pair, requestedBy: new mongoose.Types.ObjectId(), status: 'PROCESSING',
    });
    // fresh PROCESSING: not retryable (someone may still be running it)
    expect((await designer.post(`/api/comparisons/${stuck._id}/retry`, {})).status).toBe(409);
    // make it old, bypassing Mongoose timestamps
    await Comparison.collection.updateOne({ _id: stuck._id }, { $set: { updatedAt: new Date(Date.now() - 10 * 60 * 1000) } });
    ai.compareDocuments.mockResolvedValue(aiReturns(THREE));
    expect((await designer.post(`/api/comparisons/${stuck._id}/retry`, {})).status).toBe(201);
  });
});

describe('access control', () => {
  let readyId, pair;
  beforeAll(async () => {
    pair = await newPair();
    ai.compareDocuments.mockResolvedValue(aiReturns(THREE));
    readyId = (await designer.post(projectUrl, pair)).body.comparison._id;
  });

  test('Beta Reviewer gets 404 reading, listing, creating and retrying on Alpha records', async () => {
    const beta = await loginAs(app, 'betaReviewer');
    expect((await beta.agent.get(`/api/comparisons/${readyId}`)).status).toBe(404);
    expect((await beta.agent.get(projectUrl)).status).toBe(404);
    expect((await beta.post(projectUrl, pair)).status).toBe(404);
    expect((await beta.post(`/api/comparisons/${readyId}/retry`, {})).status).toBe(404);
  });

  test('Marketing gets 403', async () => {
    const m = await loginAs(app, 'marketing');
    expect((await m.agent.get(`/api/comparisons/${readyId}`)).status).toBe(403);
    expect((await m.post(projectUrl, pair)).status).toBe(403);
  });

  test('versions from another organisation cannot be compared inside my project', async () => {
    const { Organisation, Project, DocumentVersion } = require('../src/models');
    const beta = await Organisation.findOne({ slug: 'beta' });
    const betaV1 = await DocumentVersion.findOne({ orgId: beta._id });
    const res = await designer.post(projectUrl, { fromVersionId: pair.fromVersionId, toVersionId: String(betaV1._id) });
    expect(res.status).toBe(404);
    expect(ai.compareDocuments).not.toHaveBeenCalledWith(expect.objectContaining({ newText: betaV1.content }));
    expect(Project).toBeDefined();
  });

  test('detail and list return changes and statuses to a same-org Reviewer', async () => {
    const detail = await reviewer.agent.get(`/api/comparisons/${readyId}`);
    expect(detail.status).toBe(200);
    expect(detail.body.changes).toHaveLength(3);
    expect(detail.body.comparison.fromVersionNo).toBeDefined();
    const list = await reviewer.agent.get(projectUrl);
    expect(list.body.comparisons.some((c) => c._id === readyId)).toBe(true);
  });

  test('requests without CSRF are 403', async () => {
    const res = await designer.agent.post(projectUrl).send(pair);
    expect([403]).toContain(res.status);
  });
});
