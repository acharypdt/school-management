export interface RateLimiter {
  check(key: string): { allowed: boolean; retryAfterSeconds: number };
}

/**
 * Cloudflare Rate Limiting binding ka shape. Ye edge par shared hota hai, isliye
 * alag-alag Worker isolates ke beech bhi count sahi rehta hai.
 */
export interface RateLimitBinding {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

const MAX_TRACKED_KEYS = 10_000;

export function createRateLimiter(options: { windowMs: number; max: number }): RateLimiter {
  let buckets = new Map<string, { count: number; resetAt: number }>();

  return {
    check(key: string) {
      const now = Date.now();

      // Bound memory usage in long-lived Worker isolates by dropping expired keys.
      if (buckets.size >= MAX_TRACKED_KEYS) {
        const fresh = new Map<string, { count: number; resetAt: number }>();
        for (const [bucketKey, bucket] of buckets) {
          if (bucket.resetAt > now) fresh.set(bucketKey, bucket);
        }
        buckets = fresh;
      }

      const existing = buckets.get(key);

      if (!existing || existing.resetAt <= now) {
        buckets.set(key, { count: 1, resetAt: now + options.windowMs });
        return { allowed: true, retryAfterSeconds: 0 };
      }

      existing.count += 1;
      if (existing.count > options.max) {
        return {
          allowed: false,
          retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
        };
      }
      return { allowed: true, retryAfterSeconds: 0 };
    },
  };
}

export function clientKey(c: { req: { header(name: string): string | undefined } }): string {
  return (
    c.req.header('cf-connecting-ip') ||
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  );
}
