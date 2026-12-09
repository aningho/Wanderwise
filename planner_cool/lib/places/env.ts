import type { PlacesFallback } from "@/lib/places/types";

export type PlacesConfig = {
  apiKey: string | null;
  maxRequestsPerPlan: number;
  extraRequests: number;
  dailyLimit: number;
  fallback: PlacesFallback | "ai" | "none";
  minRating: number;
  minReviews: number;
  cacheSeconds: number;
  /** How long a whole place pool may be reused across travellers, in seconds. */
  poolCacheSeconds: number;
};

function readNumber(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function readInteger(name: string, fallback: number, min: number, max: number): number {
  return Math.round(readNumber(name, fallback, min, max));
}

export function placesConfig(): PlacesConfig {
  const fallbackEnv = (process.env.PLACES_FALLBACK ?? "ai").trim().toLowerCase();
  const fallback = fallbackEnv === "none" ? "none" : "ai";

  return {
    apiKey: process.env.GOOGLE_PLACES_API_KEY?.trim() || null,
    maxRequestsPerPlan: readInteger("PLACES_MAX_REQUESTS_PER_PLAN", 3, 0, 10),
    extraRequests: readInteger("PLACES_EXTRA_REQUESTS", 1, 0, 3),
    dailyLimit: readInteger("PLACES_DAILY_LIMIT", 30, 0, 100_000),
    fallback,
    minRating: readNumber("PLACES_MIN_RATING", 4, 0, 5),
    minReviews: readInteger("PLACES_MIN_REVIEWS", 20, 0, 100_000),
    cacheSeconds: readInteger("PLACES_CACHE_SECONDS", 0, 0, 86_400),
    // Google's terms let place IDs be stored long-term but restrict the rest of
    // the content. A week is a safe default; the writer caps it at 30 days.
    poolCacheSeconds: readInteger("PLACES_POOL_CACHE_HOURS", 24 * 7, 0, 24 * 30) * 3600,
  };
}

export function hasPlacesKey(): boolean {
  return Boolean(process.env.GOOGLE_PLACES_API_KEY?.trim());
}
