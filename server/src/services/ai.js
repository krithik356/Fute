// The ONLY file that talks to OpenAI, and only ever from the server.
const OpenAI = require('openai');
const env = require('../config/env');
const { buildMessages, RESPONSE_FORMAT } = require('./aiPrompt');
const { AiOutputError } = require('../lib/aiOutput');

class AiConfigError extends Error {
  constructor() {
    super('OPENAI_API_KEY or OPENAI_MODEL is not set');
    this.name = 'AiConfigError';
  }
}

let client;
function getClient() {
  if (!env.OPENAI_API_KEY || !env.OPENAI_MODEL) throw new AiConfigError();
  // maxRetries 0: a retry is a deliberate user action (and costs money), never hidden.
  client ||= new OpenAI({ apiKey: env.OPENAI_API_KEY, timeout: env.OPENAI_TIMEOUT_MS, maxRetries: 0 });
  return client;
}

// Returns the model's raw JSON text plus token usage. Parsing/validation happens in the caller.
async function compareDocuments({ oldText, newText }) {
  const res = await getClient().chat.completions.create({
    model: env.OPENAI_MODEL,
    messages: buildMessages(oldText, newText),
    response_format: RESPONSE_FORMAT,
    max_completion_tokens: 4000,
  });
  const choice = res.choices[0];
  const usage = { input: res.usage?.prompt_tokens || 0, output: res.usage?.completion_tokens || 0 };
  if (choice.message.refusal) throw Object.assign(new AiOutputError('AI refused the request'), { usage });
  if (choice.finish_reason === 'length') throw Object.assign(new AiOutputError('AI output was cut off'), { usage });
  return { raw: choice.message.content, usage };
}

module.exports = { compareDocuments, AiConfigError };
