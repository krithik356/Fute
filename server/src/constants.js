// Shared enums. Keep every allowed value in one place so models, Zod schemas and tests agree.
const ROLES = Object.freeze({
  DESIGNER: 'DESIGNER',
  REVIEWER: 'REVIEWER',
  MARKETING: 'MARKETING',
});

const COMPARISON_STATUS = Object.freeze({
  PROCESSING: 'PROCESSING',
  READY: 'READY',
  FAILED: 'FAILED',
});

const CHANGE_STATUS = Object.freeze({
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
});

const CERTAINTY = Object.freeze({
  STATED: 'stated',
  INFERRED: 'inferred',
  UNCERTAIN: 'uncertain',
});

const DECISIONS = Object.freeze({
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
});

// Departments an AI-detected change can affect (who must react, e.g. brochure vs sales pitch).
const DEPARTMENTS = Object.freeze(['Marketing', 'Sales']);

const values = (o) => Object.values(o);

module.exports = { ROLES, COMPARISON_STATUS, CHANGE_STATUS, CERTAINTY, DECISIONS, DEPARTMENTS, values };
