import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

// These service-role routes once built a cookie-backed @supabase/ssr client.
// It could not parse the app's auth-helpers session cookie and answered with
// a Set-Cookie that deleted it, so opening any performance page signed the
// user out. They must use a plain service client that never touches cookies.
const ROUTES = [
  'src/app/api/performance/goals/route.ts',
  'src/app/api/performance/goals/update/route.ts',
  'src/app/api/performance/pulse/submit/route.ts',
];

describe('performance API routes do not manage auth cookies', () => {
  for (const route of ROUTES) {
    it(route, () => {
      const src = readFileSync(path.join(process.cwd(), route), 'utf8');
      expect(src).not.toMatch(/from '@supabase\/ssr'/);
      expect(src).not.toMatch(/from 'next\/headers'/);
      expect(src).toMatch(/persistSession: false/);
    });
  }
});
