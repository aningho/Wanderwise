import { transportConfig } from "@/lib/transport/config";
import type { IntercityLegInput, TransportMode } from "@/lib/transport/types";

export const TRANSITOUS_ATTRIBUTION = "https://transitous.org/sources/";

export type TransitousLeg = {
  durationMinutes: number;
  transfers: number;
  mode: TransportMode;
  operators: string[];
  checkedAt: string;
};

type MotisLeg = {
  mode?: string;
  duration?: number;
  agencyName?: string;
  routeShortName?: string;
  displayName?: string;
};

type MotisItinerary = {
  duration?: number;
  transfers?: number;
  legs?: MotisLeg[];
};

type CacheEntry = { value: TransitousLeg | null; expiresAt: number };
const cache = new Map<string, CacheEntry>();

let chain: Promise<unknown> = Promise.resolve();
let lastRequestAt = 0;

export function clearTransitousCache(): void {
  cache.clear();
  chain = Promise.resolve();
  lastRequestAt = 0;
}

function cacheKey(input: IntercityLegInput): string {
  const from = `${input.fromCoords.lat.toFixed(4)},${input.fromCoords.lng.toFixed(4)}`;
  const to = `${input.toCoords.lat.toFixed(4)},${input.toCoords.lng.toFixed(4)}`;
  return `${from}>${to}|${input.date ?? "next-weekday"}`;
}

function representativeTime(date?: string): string {
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return `${date}T09:00:00Z`;
  }
  const now = new Date();
  now.setUTCHours(9, 0, 0, 0);
  while (now.getUTCDay() === 0 || now.getUTCDay() === 6) {
    now.setUTCDate(now.getUTCDate() + 1);
  }
  return now.toISOString();
}

function primaryMode(legs: MotisLeg[]): TransportMode | null {
  const modes = legs.map((leg) => (leg.mode ?? "").toUpperCase());
  if (modes.some((mode) => ["RAIL", "HIGHSPEED_RAIL", "LONG_DISTANCE", "NIGHT_RAIL", "REGIONAL_RAIL", "SUBURBAN"].includes(mode))) {
    return "train";
  }
  if (modes.includes("AIRPLANE")) return "flight";
  if (modes.includes("FERRY")) return "ferry";
  if (modes.includes("COACH") || modes.includes("BUS")) return "coach";
  return null;
}

async function throttled<T>(run: () => Promise<T>): Promise<T> {
  const job = chain.then(async () => {
    const wait = Math.max(0, lastRequestAt + 1_000 - Date.now());
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    lastRequestAt = Date.now();
    return run();
  });
  chain = job.then(
    () => undefined,
    () => undefined,
  );
  return job;
}

async function requestOnce(url: URL, signal: AbortSignal): Promise<Response> {
  return fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": transportConfig().userAgent,
    },
    signal,
  });
}

async function fetchItineraries(url: URL): Promise<MotisItinerary[] | null> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await throttled(() => requestOnce(url, AbortSignal.timeout(8_000)));
      if (response.status === 429 || (response.status >= 400 && response.status < 500)) return null;
      if (response.status >= 500 && attempt === 0) continue;
      if (!response.ok) return null;

      const payload = (await response.json()) as { itineraries?: MotisItinerary[] };
      return Array.isArray(payload.itineraries) ? payload.itineraries : [];
    } catch {
      if (attempt === 0) continue;
      return null;
    }
  }
  return null;
}

export async function fetchTransitousLeg(
  input: IntercityLegInput,
): Promise<TransitousLeg | null> {
  const config = transportConfig();
  if (!config.transitousEnabled) return null;

  const key = cacheKey(input);
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const url = new URL(`${config.transitousUrl.replace(/\/+$/, "")}/plan`);
  url.searchParams.set("fromPlace", `${input.fromCoords.lat},${input.fromCoords.lng}`);
  url.searchParams.set("toPlace", `${input.toCoords.lat},${input.toCoords.lng}`);
  url.searchParams.set("time", representativeTime(input.date));
  url.searchParams.set("numItineraries", "3");

  const itineraries = await fetchItineraries(url);
  const best = itineraries
    ?.filter((itinerary) => typeof itinerary.duration === "number")
    .sort((a, b) => (a.duration ?? Infinity) - (b.duration ?? Infinity))[0];

  const mode = best?.legs ? primaryMode(best.legs) : null;
  const value: TransitousLeg | null =
    best && mode
      ? {
          durationMinutes: Math.max(1, Math.round((best.duration ?? 0) / 60)),
          transfers: Math.max(0, best.transfers ?? 0),
          mode,
          operators: Array.from(
            new Set(
              (best.legs ?? [])
                .map((leg) => leg.agencyName?.trim())
                .filter((name): name is string => Boolean(name)),
            ),
          ).slice(0, 4),
          checkedAt: new Date().toISOString(),
        }
      : null;

  cache.set(key, {
    value,
    expiresAt: Date.now() + config.cacheSeconds * 1000,
  });
  return value;
}
