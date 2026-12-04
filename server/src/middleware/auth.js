const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { User } = require('../models');
const { toObjectId } = require('../lib/http');

const SESSION_COOKIE = 'pcd_session';
const SESSION_HOURS = 8;

const signSession = (userId) =>
  jwt.sign({ sub: String(userId) }, env.JWT_SECRET, { algorithm: 'HS256', expiresIn: `${SESSION_HOURS}h` });

// The token carries ONLY the user id. orgId and role are re-read from the database on every
// request, so they can never come from the client, and a role change or removal applies at once.
async function requireAuth(req, res, next) {
  try {
    const token = req.cookies[SESSION_COOKIE];
    if (!token) return res.status(401).json({ error: 'Not authenticated' });

    let payload;
    try {
      payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
    } catch {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const userId = toObjectId(payload.sub);
    const user = userId && (await User.findById(userId));
    if (!user) return res.status(401).json({ error: 'Not authenticated' });

    req.user = { id: user._id, orgId: user.orgId, role: user.role, department: user.department, name: user.name };
    next();
  } catch (err) {
    next(err);
  }
}

// Wrong role -> 403. Always place after requireAuth.
const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'Forbidden' });

module.exports = { requireAuth, requireRole, signSession, SESSION_COOKIE, SESSION_HOURS };
