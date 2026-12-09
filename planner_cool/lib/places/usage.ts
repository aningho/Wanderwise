import { hasServiceRoleKey, serviceClient } from "@/lib/supabase/service";
import { utcDayStart } from "@/lib/llm/time";

/**
 * The Google Places daily soft cap.
 *
 * It used to live in process memory, which is meaningless on serverless: every
 * instance counts from zero and the cap never holds. It now goes through the
 * same service-role Supabase table and RPC pattern as the LLM quota, with an
 * in-memory fallback for local development.
 */

export type DailyUsage = {
  day: string;
  count: number;
};

type PlaceUsageState = {
  dayStart: number;
  count: number;
  exhaustedUntil: number;
};

const globalStore = globalThis as typeof globalThis & {
  __wanderwisePlacesUsageState?: PlaceUsageState;
  __wanderwisePlacesPoolCache?: Map<string, { expiresAt: number; value: unknown }>;
};

function memoryState(now: number): PlaceUsageState {
  const dayStart = utcDayStart(now);
  const existing = globalStore.__wanderwisePlacesUsageState;
  if (!existing || existing.dayStart !== dayStart) {
    const next: PlaceUsageState = { dayStart, count: 0, exhaustedUntil: 0 };
    globalStore.__wanderwisePlacesUsageState = next;
    return next;
  }
  return existing;
}

export function utcDay(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

/**
 * Reserve one request against the daily cap.
 *
 * With a service role key this is atomic in Postgres, so two instances cannot
 * both spend the final request. Without one it is process-local, which is fine
 * for local development and is documented as such in the env file.
 */
export async function consumeDailyRequest(
  limit: number,
  now = Date.now(),
): Promise<{ ok: true; used: number } | { ok: false; reason: "daily_limit"; used: number }> {
  if (limit <= 0) return { ok: false, reason: "daily_limit", used: 0 };

  if (hasServiceRoleKey()) {
    const client = serviceClient();
    if (client) {
      const { data, error } = await client.rpc("places_usage_reserve", {
        p_day_start: utcDayStart(now),
        p_limit: limit,
      });
      if (!error) {
        const row = (Array.isArray(data) ? data[0] : data) as
          | { ok: boolean; used: number }
          | null;
        if (row) {
          return row.ok
            ? { ok: true, used: Number(row.used) }
            : { ok: false, reason: "daily_limit", used: Number(row.used) };
        }
      } else {
        console.warn(`[WanderWise Places] daily cap store failed: ${error.message}`);
      }
    }
  }

  const state = memoryState(now);
  if (state.count >= limit) {
    return { ok: false, reason: "daily_limit", used: state.count };
  }
  state.count += 1;
  return { ok: true, used: state.count };
}

export function dailyUsage(now = Date.now()): DailyUsage {
  const state = memoryState(now);
  return { day: utcDay(now), count: state.count };
}

export function markProviderExhausted(now = Date.now(), durationMs = 10 * 60_000): void {
  memoryState(now).exhaustedUntil = now + durationMs;
}

export function isProviderExhausted(now = Date.now()): boolean {
  return memoryState(now).exhaustedUntil > now;
}

export function resetPlacesUsage(): void {
  globalStore.__wanderwisePlacesUsageState = undefined;
  globalStore.__wanderwisePlacesPoolCache = undefined;
}

export function clearProviderExhausted(now = Date.now()): void {
  const state = globalStore.__wanderwisePlacesUsageState;
  if (state) {
    state.exhaustedUntil = 0;
    state.dayStart = utcDayStart(now);
  }
}

/**
 * Place-pool cache keyed by destination, interests and a pace bucket.
 *
 * Google's caching terms allow storing place IDs indefinitely but restrict the
 * rest of the content, so the TTL here is capped at 30 days and the default is
 * a week. Re-using a pool across travellers planning the same destination is
 * what turns three Places requests into zero for the second traveller.
 */
export type PlacePoolCacheEntry<T> = { value: T; expiresAt: number };

const POOL_KEY = "__wanderwisePlacesPoolCache";

function poolCache(): Map<string, PlacePoolCacheEntry<unknown>> {
  if (!globalStore[POOL_KEY]) globalStore[POOL_KEY] = new Map();
  return globalStore[POOL_KEY] as Map<string, PlacePoolCacheEntry<unknown>>;
}

export function placePoolKey(input: {
  destination: string;
  interests: string[];
  pace: string;
}): string {
  const paceBucket =
    input.pace === "Relaxed" || input.pace === "Packed" ? input.pace : "Balanced";
  return [
    input.destination.trim().toLowerCase(),
    [...input.interests].map((item) => item.toLowerCase()).sort().join("+"),
    paceBucket,
  ].join("|");
}

export function readPlacePoolCache<T>(key: string, now = Date.now()): T | undefined {
  const entry = poolCache().get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= now) {
    poolCache().delete(key);
    return undefined;
  }
  return entry.value as T;
}

export function writePlacePoolCache<T>(key: string, value: T, ttlMs: number, now = Date.now()): void {
  // Never extend past the 30 days Google's terms allow for cached content.
  const ttl = Math.min(30 * 86_400_000, Math.max(0, ttlMs));
  if (ttl <= 0) return;
  poolCache().set(key, { value, expiresAt: now + ttl });
}
