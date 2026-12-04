const request = require('supertest');
const { setup, teardown, loginAs, USERS } = require('./helpers');

let app;
beforeAll(async () => { app = await setup(); }, 120000);
afterAll(teardown);

describe('authentication', () => {
  test('login sets an HttpOnly session cookie and never returns the password hash', async () => {
    const [email, password] = USERS.designer;
    const res = await request(app).post('/api/auth/login').send({ email, password });
    expect(res.status).toBe(200);
    const session = res.headers['set-cookie'].find((c) => c.startsWith('pcd_session='));
    expect(session).toMatch(/HttpOnly/i);
    expect(session).toMatch(/SameSite=Strict/i);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$2b\$/);
    expect(res.body.organisation.name).toBe('Alpha');
    expect(res.body.user.role).toBe('DESIGNER');
  });

  test('wrong password and unknown email give the same 401 message', async () => {
    const [email] = USERS.designer;
    const a = await request(app).post('/api/auth/login').send({ email, password: 'nope' });
    const b = await request(app).post('/api/auth/login').send({ email: 'ghost@alpha.example.test', password: 'nope' });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body.error).toBe(b.body.error);
  });

  test('malformed login input is a 400', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'not-an-email' });
    expect(res.status).toBe(400);
  });

  test('/me requires a session, then returns role and branding', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    const { agent } = await loginAs(app, 'betaReviewer');
    const res = await agent.get('/api/auth/me');
    expect(res.status).toBe(200);
    expect(res.body.organisation.name).toBe('Beta');
    expect(res.body.organisation.branding.logoText).toBe('BETA');
  });

  test('a forged or tampered session cookie is rejected', async () => {
    const res = await request(app).get('/api/auth/me').set('Cookie', 'pcd_session=not.a.jwt');
    expect(res.status).toBe(401);
  });

  test('logout without the CSRF header is refused; with it, the session ends', async () => {
    const { agent, post } = await loginAs(app, 'designer');
    expect((await agent.post('/api/auth/logout')).status).toBe(403);
    expect((await post('/api/auth/logout', {})).status).toBe(200);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });
});
