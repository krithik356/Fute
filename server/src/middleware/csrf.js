const crypto = require('crypto');
const env = require('../config/env');

const CSRF_COOKIE = 'pcd_csrf';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

const cookieOptions = () => ({
  httpOnly: false, // the React app must read it to echo it back in a header
  sameSite: 'strict',
  secure: env.NODE_ENV === 'production',
  path: '/',
});

const issueCsrfCookie = (res) => {
  const token = crypto.randomBytes(32).toString('hex');
  res.cookie(CSRF_COOKIE, token, cookieOptions());
  return token;
};

// Double-submit cookie: a state-changing request must send the csrf cookie's value in the
// X-CSRF-Token header. A cross-site page can make the browser send the cookie but cannot read it
// to build the header. The session cookie is also SameSite=Strict, a second layer.
// Login is exempt (no session yet to protect) and is rate-limited instead.
function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method) || req.path === '/auth/login') return next();

  const cookie = req.cookies[CSRF_COOKIE];
  const header = req.get('X-CSRF-Token');
  const ok =
    cookie && header && cookie.length === header.length &&
    crypto.timingSafeEqual(Buffer.from(cookie), Buffer.from(header));
  return ok ? next() : res.status(403).json({ error: 'Invalid CSRF token' });
}

module.exports = { csrfProtection, issueCsrfCookie, CSRF_COOKIE, cookieOptions };
