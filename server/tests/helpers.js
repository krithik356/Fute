// Test harness: in-memory MongoDB replica set (transactions work), real seed data, real app.
// It sets MONGODB_URI itself, so tests can never touch your Atlas database.
const request = require('supertest');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

const PASSWORDS = {
  SEED_PASSWORD_ALPHA_DESIGNER: 'test-designer-pw',
  SEED_PASSWORD_ALPHA_REVIEWER: 'test-reviewer-pw',
  SEED_PASSWORD_ALPHA_MARKETING: 'test-marketing-pw',
  SEED_PASSWORD_ALPHA_SALES: 'test-sales-pw',
  SEED_PASSWORD_BETA_REVIEWER: 'test-beta-pw',
};
const USERS = {
  designer: ['designer@alpha.example.test', PASSWORDS.SEED_PASSWORD_ALPHA_DESIGNER],
  alphaReviewer: ['reviewer@alpha.example.test', PASSWORDS.SEED_PASSWORD_ALPHA_REVIEWER],
  marketing: ['marketing@alpha.example.test', PASSWORDS.SEED_PASSWORD_ALPHA_MARKETING],
  sales: ['sales@alpha.example.test', PASSWORDS.SEED_PASSWORD_ALPHA_SALES],
  betaReviewer: ['reviewer@beta.example.test', PASSWORDS.SEED_PASSWORD_BETA_REVIEWER],
};

let replSet;

async function setup() {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  Object.assign(process.env, {
    NODE_ENV: 'test',
    MONGODB_URI: replSet.getUri(),
    JWT_SECRET: 'test-secret-test-secret-test-secret-123456',
    MAX_UPLOAD_MB: '1',
    ...PASSWORDS,
  });
  const mongoose = require('mongoose');
  await mongoose.connect(process.env.MONGODB_URI);
  const { seedOrganisation } = require('../src/seed/seed');
  for (const cfg of require('../src/config/organisations')) await seedOrganisation(cfg);
  return require('../src/app');
}

async function teardown() {
  await require('mongoose').disconnect();
  await replSet.stop();
}

// Logs in and returns a cookie-keeping agent plus a helper that attaches the CSRF header.
async function loginAs(app, who) {
  const [email, password] = USERS[who];
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email, password });
  if (res.status !== 200) throw new Error(`login failed for ${who}: ${res.status}`);
  const csrf = res.headers['set-cookie'].find((c) => c.startsWith('pcd_csrf=')).split(';')[0].split('=')[1];
  return {
    agent,
    csrf,
    post: (url, body) => agent.post(url).set('X-CSRF-Token', csrf).send(body),
    upload: (url, buffer, filename) => agent.post(url).set('X-CSRF-Token', csrf).attach('file', buffer, { filename }),
  };
}

module.exports = { setup, teardown, loginAs, USERS };
