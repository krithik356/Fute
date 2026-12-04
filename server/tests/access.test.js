const mongoose = require('mongoose');
const { setup, teardown, loginAs } = require('./helpers');

let app;
let alphaProjectId;
let alphaChangeId;

beforeAll(async () => {
  app = await setup();
  const { Organisation, Project, Change } = require('../src/models');
  const alpha = await Organisation.findOne({ slug: 'alpha' });
  alphaProjectId = String((await Project.findOne({ orgId: alpha._id }))._id);
  const change = await Change.create({
    orgId: alpha._id, comparisonId: new mongoose.Types.ObjectId(),
    field: 'Entrance facade', oldValue: 'limestone', newValue: 'terracotta',
    department: 'Marketing', certainty: 'stated',
  });
  alphaChangeId = String(change._id);
}, 120000);
afterAll(teardown);

describe('tenant isolation: Beta Reviewer vs Alpha records', () => {
  test('project list only contains the caller organisation', async () => {
    const { agent } = await loginAs(app, 'betaReviewer');
    const res = await agent.get('/api/projects');
    expect(res.body.projects.map((p) => p.name)).toEqual(['Project B']);
  });

  test("Alpha's project by URL/API id is 404 for Beta, 200 for Alpha", async () => {
    const beta = await loginAs(app, 'betaReviewer');
    expect((await beta.agent.get(`/api/projects/${alphaProjectId}`)).status).toBe(404);
    const alpha = await loginAs(app, 'alphaReviewer');
    expect((await alpha.agent.get(`/api/projects/${alphaProjectId}`)).status).toBe(200);
  });

  test('a malformed id is 404, not a 500', async () => {
    const { agent } = await loginAs(app, 'betaReviewer');
    expect((await agent.get('/api/projects/not-an-id')).status).toBe(404);
  });

  test('orgId sent by the client is ignored', async () => {
    const { Organisation } = require('../src/models');
    const alpha = await Organisation.findOne({ slug: 'alpha' });
    const { agent } = await loginAs(app, 'betaReviewer');
    const res = await agent.get(`/api/projects?orgId=${alpha._id}`);
    expect(res.body.projects.map((p) => p.name)).toEqual(['Project B']);
  });

  test('Beta Reviewer cannot approve an Alpha change (404, as if it does not exist)', async () => {
    const { post } = await loginAs(app, 'betaReviewer');
    const res = await post(`/api/changes/${alphaChangeId}/decision`, { decision: 'APPROVED', comment: 'x' });
    expect(res.status).toBe(404);
  });

  test('unauthenticated requests are 401', async () => {
    const request = require('supertest');
    expect((await request(app).get('/api/projects')).status).toBe(401);
  });
});

describe('role enforcement on the server', () => {
  test.each(['marketing', 'designer'])('%s cannot approve (403)', async (who) => {
    const { post } = await loginAs(app, who);
    const res = await post(`/api/changes/${alphaChangeId}/decision`, { decision: 'APPROVED', comment: 'x' });
    expect(res.status).toBe(403);
  });

  test('the same-org Reviewer passes the guards (not 403/404)', async () => {
    const { post } = await loginAs(app, 'alphaReviewer');
    const res = await post(`/api/changes/${alphaChangeId}/decision`, { decision: 'APPROVED', comment: 'ok' });
    expect([403, 404]).not.toContain(res.status);
  });

  test('state-changing request without CSRF header is 403, even for the right role', async () => {
    const { agent } = await loginAs(app, 'alphaReviewer');
    const res = await agent.post(`/api/changes/${alphaChangeId}/decision`).send({ decision: 'APPROVED' });
    expect(res.status).toBe(403);
  });
});
