const express = require('express');
const bcrypt = require('bcrypt');
const { z } = require('zod');
const { User, Organisation } = require('../models');
const { asyncHandler } = require('../lib/http');
const { requireAuth, signSession, SESSION_COOKIE, SESSION_HOURS } = require('../middleware/auth');
const { issueCsrfCookie, CSRF_COOKIE, cookieOptions } = require('../middleware/csrf');
const { loginLimiter } = require('../middleware/rateLimit');
const env = require('../config/env');

const router = express.Router();

const loginSchema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(1).max(200),
});

// Compared against when the email is unknown, so "no such user" and "wrong password"
// take the same time and return the same message.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

// What the UI needs: who you are and your organisation's name/branding.
async function sessionPayload(user) {
  const org = await Organisation.findById(user.orgId).lean();
  return {
    user: { id: user._id, name: user.name, email: user.email, role: user.role, department: user.department },
    organisation: { name: org.name, branding: org.branding },
  };
}

router.post('/login', loginLimiter, asyncHandler(async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
  const ok = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !ok) return res.status(401).json({ error: 'Invalid email or password' });

  res.cookie(SESSION_COOKIE, signSession(user._id), {
    httpOnly: true,
    sameSite: 'strict',
    secure: env.NODE_ENV === 'production',
    maxAge: SESSION_HOURS * 3600 * 1000,
    path: '/',
  });
  issueCsrfCookie(res);
  res.json(await sessionPayload(user));
}));

router.post('/logout', (req, res) => {
  res.clearCookie(SESSION_COOKIE, { path: '/' });
  res.clearCookie(CSRF_COOKIE, cookieOptions());
  res.json({ ok: true });
});

router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  if (!req.cookies[CSRF_COOKIE]) issueCsrfCookie(res); // re-issue if it expired or was cleared
  const user = await User.findById(req.user.id);
  res.json(await sessionPayload(user));
}));

module.exports = router;
