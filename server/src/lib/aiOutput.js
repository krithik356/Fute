const { z } = require('zod');
const { CERTAINTY, DEPARTMENTS, values } = require('../constants');

class AiOutputError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AiOutputError';
  }
}

// Mirrors the Change fields. `.strict()` rejects unknown keys, so the model cannot smuggle extras in.
const changeSchema = z.object({
  field: z.string().trim().min(1).max(100),
  oldValue: z.string().max(500),
  newValue: z.string().max(500),
  oldEvidence: z.string().max(1000),
  newEvidence: z.string().max(1000),
  department: z.enum(DEPARTMENTS),
  suggestedAction: z.string().trim().max(500),
  certainty: z.enum(values(CERTAINTY)),
}).strict();

const outputSchema = z.object({ changes: z.array(changeSchema).max(50) }).strict();

// The model's text is untrusted input: parse, then validate. Anything off -> AiOutputError.
function parseAiOutput(rawText) {
  let json;
  try {
    json = JSON.parse(rawText);
  } catch {
    throw new AiOutputError('AI output was not valid JSON');
  }
  const result = outputSchema.safeParse(json);
  if (!result.success) {
    throw new AiOutputError(`AI output failed validation: ${result.error.issues[0].path.join('.') || 'root'}`);
  }
  return result.data.changes;
}

const normalise = (s) => s.replace(/\s+/g, ' ').trim();
const quoteExists = (quote, text) => normalise(text).includes(normalise(quote));

// A quote must really appear in its own version. No quote is acceptable only when the value is
// empty (a fact that did not exist on that side). Anything unverified is downgraded to "uncertain".
// Evidence can only lower certainty, never raise it.
function verifyEvidence(change, oldText, newText) {
  const sideOk = (value, quote, text) => (quote.trim() ? quoteExists(quote, text) : value.trim() === '');
  const verified = sideOk(change.oldValue, change.oldEvidence, oldText) && sideOk(change.newValue, change.newEvidence, newText);
  return verified ? change : { ...change, certainty: CERTAINTY.UNCERTAIN };
}

module.exports = { parseAiOutput, verifyEvidence, AiOutputError, changeSchema };
