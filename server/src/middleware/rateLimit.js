const rateLimit = require('express-rate-limit');
const env = require('../config/env');

const make = (windowMinutes, max, message) =>
  rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: message },
    skip: () => env.NODE_ENV === 'test', // keep test runs deterministic
  });

const loginLimiter = make(15, 10, 'Too many login attempts. Try again later.');
// Used in Phase 4 on the AI routes (each call costs money).
const aiLimiter = make(15, 20, 'Too many AI requests. Try again later.');

module.exports = { loginLimiter, aiLimiter };
