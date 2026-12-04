const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
const { z } = require('zod');

// Validate once at startup so a missing secret fails loudly, not at the first request.
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().optional(),
  OPENAI_TIMEOUT_MS: z.coerce.number().default(30000),
  MAX_UPLOAD_MB: z.coerce.number().default(5),
  // How many proxies sit in front of the app (for correct client IPs in rate limiting).
  // 1 = host only (Render alone); 2 = Vercel proxy + Render.
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(1),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const problems = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n  ');
  throw new Error(`Invalid environment:\n  ${problems}`);
}

module.exports = parsed.data;
