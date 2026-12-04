const mongoose = require('mongoose');

// Express 4 does not catch rejected promises; this forwards them to the error handler.
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Returns the id if it is a valid ObjectId string, else null (callers answer 404).
const toObjectId = (id) => (typeof id === 'string' && mongoose.isValidObjectId(id) && /^[0-9a-f]{24}$/i.test(id) ? id : null);

const notFound = (res) => res.status(404).json({ error: 'Not found' });

// Throw this for an expected failure; the error handler turns it into a clean JSON response.
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

module.exports = { asyncHandler, toObjectId, notFound, HttpError };
