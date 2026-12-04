const { ZodError } = require('zod');
const { HttpError } = require('../lib/http');

const apiNotFound = (req, res) => res.status(404).json({ error: 'Not found' });

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: 'Invalid input', details: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`) });
  }
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
  console.error(err); // full detail stays in server logs only
  res.status(500).json({ error: 'Something went wrong' });
}

module.exports = { apiNotFound, errorHandler };
