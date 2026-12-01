import { createHash } from "node:crypto";

import { CACHE_TTL_MS } from "@/lib/constants";

type Entry = {
  value: unknown;
  expiresAt: number;
};

// Route bundles can be separate; use one cache per Node process.
const globalStore = globalThis as typeof globalThis & {
  __wanderwiseAiCache?: Map<string, Entry>;
};
const cache = globalStore.__wanderwiseAiCache ?? new Map<string, Entry>();
globalStore.__wanderwiseAiCache = cache;

export function cacheKey(parts: unknown): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

export function getCached<T>(key: string, now = Date.now()): T | undefined {
  const entry = cache.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= now) {
    cache.delete(key);
    return undefined;
  }
  return entry.value as T;
}

export function setCached(key: string, value: unknown, ttlMs = CACHE_TTL_MS, now = Date.now()): void {
  cache.set(key, { value, expiresAt: now + ttlMs });
}

export function clearCache(): void {
  cache.clear();
}
