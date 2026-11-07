import { RATE_LIMIT, RATE_WINDOW_MS } from "@/lib/constants";

type Bucket = {
  count: number;
  resetAt: number;
};

export type RateLimitResult = {
  ok: boolean;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
};

// Keep one bucket map across route bundles in the same Node process.
const globalStore = globalThis as typeof globalThis & {
  __wanderwiseRateLimitBuckets?: Map<string, Bucket>;
};
const buckets =
  globalStore.__wanderwiseRateLimitBuckets ?? new Map<string, Bucket>();
globalStore.__wanderwiseRateLimitBuckets = buckets;

export function rateLimit(
  key: string,
  options: { limit?: number; windowMs?: number; now?: number } = {},
): RateLimitResult {
  const limit = options.limit ?? RATE_LIMIT;
  const windowMs = options.windowMs ?? RATE_WINDOW_MS;
  const now = options.now ?? Date.now();

  let bucket = buckets.get(key);
  if (!bucket || now >= bucket.resetAt) {
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.set(key, bucket);
  }

  if (bucket.count >= limit) {
    return {
      ok: false,
      remaining: 0,
      resetAt: bucket.resetAt,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }

  bucket.count += 1;
  return {
    ok: true,
    remaining: limit - bucket.count,
    resetAt: bucket.resetAt,
    retryAfterSeconds: 0,
  };
}

/** Cache the resolved IP outside the edge runtime. */
export function clientKeyFromHeaders(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return headers.get("x-real-ip") || "local";
}

/** Used by tests and by a server restart is not required. */
export function resetRateLimits(): void {
  buckets.clear();
}
