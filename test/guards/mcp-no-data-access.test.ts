// The MCP endpoint is public and unauthenticated. It must never be able to
// reach customer, employee or candidate data, so none of its code may
// import a database, payment, AI or email client - or anything that does.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '../..');
const FILES = [
  'src/app/api/mcp/route.ts',
  'lib/mcp/server.ts',
  'lib/mcp/signupLink.ts',
  'lib/mcp/rateLimit.ts',
  'src/config/pricing.ts',
  'src/config/onboarding.ts',
];
const ALLOWED_IMPORTS = [
  /^@modelcontextprotocol\/sdk\//,
  /^zod$/,
  /^\.\/(signupLink|rateLimit|onboarding)$/,
  /^(\.\.\/)+src\/config\/(pricing|onboarding)$/,
  /^(\.\.\/)+lib\/mcp\/(server|rateLimit)$/,
];

describe('MCP server has no path to customer data', () => {
  for (const f of FILES) {
    it(f, () => {
      const src = readFileSync(join(ROOT, f), 'utf8');
      const imports = [...src.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
      const disallowed = imports.filter((i) => !ALLOWED_IMPORTS.some((re) => re.test(i)));
      expect(disallowed).toEqual([]);
      expect(src).not.toMatch(/process\.env\.(SUPABASE|STRIPE|OPENAI|OPENROUTER|RESEND)/);
    });
  }
});
