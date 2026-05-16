// Per-process, in-memory token bucket. Adequate for `next dev` and a single
// Node container. Will NOT enforce a global limit across multiple Vercel
// serverless instances — if you deploy on Vercel/Cloudflare, swap this for
// Upstash Redis, Vercel KV, or a managed limiter before production.

const buckets = new Map<string, { count: number; resetAt: number }>();

const SWEEP_INTERVAL_MS = 60_000;
let lastSweepAt = 0;

function sweep(now: number) {
  if (now - lastSweepAt < SWEEP_INTERVAL_MS) return;
  lastSweepAt = now;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt < now) buckets.delete(key);
  }
}

export interface RateLimitResult {
  ok: boolean;
  limit: number;
  remaining: number;
  resetInMs: number;
}

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  sweep(now);
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, limit, remaining: limit - 1, resetInMs: windowMs };
  }
  if (bucket.count >= limit) {
    return { ok: false, limit, remaining: 0, resetInMs: bucket.resetAt - now };
  }
  bucket.count += 1;
  return {
    ok: true,
    limit,
    remaining: limit - bucket.count,
    resetInMs: bucket.resetAt - now,
  };
}

export function clientKey(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]!.trim();
  const real = request.headers.get("x-real-ip");
  if (real) return real.trim();
  return "unknown";
}
