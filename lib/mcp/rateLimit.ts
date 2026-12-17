// Fixed-window rate limiter for the public MCP endpoint, keyed by client IP.
// In-memory, so each serverless instance counts on its own: it stops a
// single client hammering one instance, not a distributed flood. Same
// approach as src/app/api/contact/route.ts. Swap for a shared store
// (e.g. Upstash) if the endpoint ever needs a hard global limit.

export const MCP_RATE_LIMIT = { windowMs: 60_000, max: 60 } as const;

type Bucket = { start: number; count: number };
const buckets = new Map<string, Bucket>();

export function clientIp(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return headers.get('x-real-ip')?.trim() || 'unknown';
}

/** Returns seconds to wait if the caller is over the limit, otherwise null. */
export function checkRateLimit(key: string, now = Date.now(), limit = MCP_RATE_LIMIT): number | null {
  // Drop expired buckets now and then so the map can't grow without bound.
  if (buckets.size > 5000) {
    for (const [k, b] of buckets) if (now - b.start >= limit.windowMs) buckets.delete(k);
  }

  const bucket = buckets.get(key);
  if (!bucket || now - bucket.start >= limit.windowMs) {
    buckets.set(key, { start: now, count: 1 });
    return null;
  }
  if (bucket.count >= limit.max) {
    return Math.ceil((bucket.start + limit.windowMs - now) / 1000);
  }
  bucket.count += 1;
  return null;
}

/** Test helper. */
export function resetRateLimit(): void {
  buckets.clear();
}
