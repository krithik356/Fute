const path = require('path');
const fs = require('fs');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const env = require('./config/env');
const { csrfProtection } = require('./middleware/csrf');
const { apiNotFound, errorHandler } = require('./middleware/errors');

const app = express();
// Behind the host's proxy (and Vercel's, if used): real client IPs for rate limiting.
if (env.NODE_ENV === 'production') app.set('trust proxy', env.TRUST_PROXY_HOPS);

app.use(helmet());
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.use('/api', csrfProtection);
app.use('/api/auth', require('./routes/auth'));
const comparisons = require('./routes/comparisons');
app.use('/api/projects/:id/versions', require('./routes/versions'));
app.use('/api/projects/:id/comparisons', comparisons.projectRouter);
app.use('/api/comparisons', comparisons.directRouter);
app.use('/api/projects', require('./routes/projects'));
app.use('/api/changes', require('./routes/changes'));
app.use('/api/feed', require('./routes/feed'));
app.use('/api/alerts', require('./routes/alerts'));
app.use('/api', apiNotFound);

// In production Express also serves the built React app (single deployable).
const clientDist = path.join(__dirname, '../../client/dist');
if (env.NODE_ENV !== 'test' && fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

app.use(errorHandler);

module.exports = app;
