import { placesConfig } from "@/lib/places/env";
import { cleanPlaces, mergeIntoPool } from "@/lib/places/clean";
import {
  gemCount,
  hiddenGemQuery,
  sortPoolForDiscovery,
  tierForPlace,
  type DiscoveryMode,
} from "@/lib/places/discovery";
import {
  extrasQueryFor,
  fillExtrasFromResults,
  resolveExtras,
} from "@/lib/places/extras";
import { PlacesError, searchText } from "@/lib/places/google-client";
import { planPlaceRequests } from "@/lib/places/request-plan";
import {
  placePoolKey,
  readPlacePoolCache,
  writePlacePoolCache,
} from "@/lib/places/usage";
import type {
  PlacePoolItem,
  PlaceRequestStats,
  PlacesFallback,
  PlannedDay,
  ResolvedExtra,
  TripShape,
} from "@/lib/places/types";
import type { PlanPlace } from "@/lib/schemas/plan";
import type { DestinationChoice, TripRequest } from "@/lib/schemas/tripRequest";

export type BuiltPlaceDays = {
  shape: TripShape;
  days: PlannedDay[];
  pool: PlacePoolItem[];
  backups: PlacePoolItem[];
  stats: PlaceRequestStats;
  assumptions: string[];
};

export type CollectInput = {
  request: TripRequest;
  destination: DestinationChoice;
  shape: TripShape;
  nightlifeAllowed: boolean;
  ageRule: "kids" | "seniors" | "adults";
  discoveryMode?: DiscoveryMode;
  signal?: AbortSignal;
  /**
   * True when the client has left. Optional follow-up Places calls are skipped,
   * but requests already in flight are left to finish and cache.
   */
  shouldStop?: () => boolean;
  prefetched?: TouristOutcome;
};

function regionCodeFor(request: TripRequest, destination: DestinationChoice): string | undefined {
  if (destination.country?.toLowerCase() === "india") return "IN";
  if (!destination.country && request.documents?.nationality === "India") return "IN";
  return undefined;
}

export function touristQuery(destination: DestinationChoice): string {
  const parts = [destination.name, destination.region, destination.country].filter(
    (value): value is string => Boolean(value && value.trim()),
  );
  return `top tourist attractions in ${parts.join(", ")}`;
}

export function toPublicPlace(place: PlacePoolItem): PlanPlace {
  return {
    placeId: place.placeId,
    name: place.name,
    rank: place.rank,
    reviewsCount: place.reviewsCount,
    rating: place.rating,
    address: place.address,
    source: place.source,
    generic: place.generic,
    ...(place.tier ? { tier: place.tier } : {}),
  };
}

export function publicPool(pool: PlacePoolItem[]): PlanPlace[] {
  return pool.map(toPublicPlace);
}

export function countPlaceSources(places: PlanPlace[]): { google_places: number; ai: number } {
  return {
    google_places: places.filter((place) => place.source === "google_places").length,
    ai: places.filter((place) => place.source === "ai").length,
  };
}

export type TouristOutcome = {
  pool: PlacePoolItem[];
  requestsUsed: number;
  nextPageToken: string | null;
  failed: boolean;
  /** True when this pool came from the place-pool cache, costing no request. */
  cached?: boolean;
};

export type TouristQueryInput = {
  request: TripRequest;
  destination: DestinationChoice;
  signal?: AbortSignal;
};

export async function fetchTouristFirstPage(input: TouristQueryInput): Promise<TouristOutcome> {
  const config = placesConfig();
  if (!config.apiKey) {
    return { pool: [], requestsUsed: 0, nextPageToken: null, failed: true };
  }

  // A pool cached for this destination, interests and pace bucket costs zero
  // Places requests. The TTL is capped well inside Google's caching terms.
  const cacheKey = placePoolKey({
    destination: input.destination.name,
    interests: input.request.interests ?? [],
    pace: input.request.pace ?? "Balanced",
  });
  const cached = readPlacePoolCache<TouristOutcome>(cacheKey);
  if (cached) return { ...cached, requestsUsed: 0, cached: true };

  try {
    const first = await searchText({
      textQuery: touristQuery(input.destination),
      regionCode: regionCodeFor(input.request, input.destination),
      signal: input.signal,
    });
    const outcome: TouristOutcome = {
      pool: cleanPlaces(first.places, {
        want: 0,
        minRating: config.minRating,
        minReviews: config.minReviews,
      }).places,
      requestsUsed: 1,
      nextPageToken: first.nextPageToken,
      failed: false,
    };
    if (outcome.pool.length) {
      writePlacePoolCache(cacheKey, outcome, config.poolCacheSeconds * 1000);
    }
    return outcome;
  } catch (error) {
    if (error instanceof PlacesError) {
      return { pool: [], requestsUsed: 0, nextPageToken: null, failed: true };
    }
    throw error;
  }
}

async function fetchTouristPool(
  input: CollectInput,
  want: number,
  maxRequests: number,
  prefetched?: TouristOutcome,
): Promise<TouristOutcome> {
  const config = placesConfig();
  if (!config.apiKey || want <= 0 || maxRequests <= 0) {
    return { pool: [], requestsUsed: 0, nextPageToken: null, failed: true };
  }

  const query = touristQuery(input.destination);
  const regionCode = regionCodeFor(input.request, input.destination);
  const plan = planPlaceRequests(want, maxRequests);
  let requestsUsed = 0;

  try {
    const first = prefetched
      ? { places: prefetched.pool, nextPageToken: prefetched.nextPageToken }
      : await searchText({
          textQuery: query,
          regionCode,
          signal: input.signal,
        });
    requestsUsed = prefetched ? prefetched.requestsUsed : 1;
    let pool = prefetched
      ? prefetched.pool
      : cleanPlaces(first.places, {
          want: plan.targetPoolSize,
          minRating: config.minRating,
          minReviews: config.minReviews,
        }).places;

    if (
      pool.length < want &&
      first.nextPageToken &&
      requestsUsed < plan.maxRequests &&
      !input.shouldStop?.()
    ) {
      const second = await searchText({
        textQuery: query,
        pageToken: first.nextPageToken,
        regionCode,
        signal: input.signal,
      });
      requestsUsed += 1;
      pool = cleanPlaces(mergeIntoPool(pool, second.places), {
        want: plan.targetPoolSize,
        minRating: config.minRating,
        minReviews: config.minReviews,
      }).places;
      return { pool, requestsUsed, nextPageToken: second.nextPageToken, failed: false };
    }

    return { pool, requestsUsed, nextPageToken: first.nextPageToken, failed: false };
  } catch (error) {
    if (error instanceof PlacesError) {
      return { pool: [], requestsUsed, nextPageToken: null, failed: true };
    }
    throw error;
  }
}

export function buildPlannedDays(
  shape: TripShape,
  pool: PlacePoolItem[],
  extras: Map<number, ResolvedExtra[]>,
  discoveryMode: DiscoveryMode = "balanced",
): { days: PlannedDay[]; used: PlacePoolItem[]; backups: PlacePoolItem[] } {
  const quotas = shape.days.map((day) => ({ day: day.day, touristPlaces: Math.max(0, day.touristPlaces) }));
  const ranked = sortPoolForDiscovery(pool, discoveryMode)
    .slice(0, quotas.reduce((sum, quota) => sum + quota.touristPlaces, 0));

  const leftover = ranked.slice();
  const days: PlannedDay[] = shape.days.map((day) => {
    const places = leftover
      .splice(0, Math.max(0, day.touristPlaces))
      .map((place) => ({ ...place, tier: tierForPlace(place, pool) }));
    return {
      day: day.day,
      availability: day.availability,
      places,
      extras: extras.get(day.day) ?? [],
    };
  });

  const usedIds = new Set(days.flatMap((day) => day.places.map((place) => place.placeId)));
  const backups = pool
    .filter((place) => !usedIds.has(place.placeId))
    .sort((a, b) => (a.rank ?? Number.MAX_SAFE_INTEGER) - (b.rank ?? Number.MAX_SAFE_INTEGER));

  return { days, used: days.flatMap((day) => day.places), backups };
}

export async function collectPlaces(input: CollectInput): Promise<BuiltPlaceDays> {
  const config = placesConfig();
  const assumptions: string[] = [];
  const want = input.shape.days.reduce((sum, day) => sum + day.touristPlaces, 0);

  const tourist = await fetchTouristPool(
    input,
    want,
    config.maxRequestsPerPlan,
    input.prefetched,
  );
  let requestsUsed = tourist.requestsUsed;
  let pool = tourist.pool;
  const discoveryMode = input.discoveryMode ?? "balanced";

  if (
    discoveryMode !== "famous" &&
    want > 0 &&
    requestsUsed < config.maxRequestsPerPlan &&
    pool.length > 0 &&
    !input.shouldStop?.()
  ) {
    const needed = Math.ceil(want * (discoveryMode === "gems" ? 0.6 : 0.35));
    if (gemCount(pool) < needed) {
      try {
        const gems = await searchText({
          textQuery: hiddenGemQuery(input.destination.name),
          signal: input.signal,
          kind: "tourist",
        });
        requestsUsed += 1;
        pool = cleanPlaces(mergeIntoPool(pool, gems.places), {
          want: planPlaceRequests(want, config.maxRequestsPerPlan).targetPoolSize,
          minRating: config.minRating,
          minReviews: config.minReviews,
        }).places;
      } catch {
        assumptions.push("Google Places could not return the lesser-known places for this trip.");
      }
    }
  }

  const extrasResolution = resolveExtras({
    days: input.shape.days.map((day) => ({ day: day.day, extras: day.extras })),
    pool,
    easyAccessOnly: input.ageRule !== "adults",
    nightlifeAllowed: input.nightlifeAllowed,
    allowExtraRequest: config.extraRequests > 0,
  });

  let resolvedExtras = extrasResolution;

  // Part 5: only pay for the extra search when the main pool genuinely cannot
  // satisfy it. `resolveExtras` already filled what it could from the pool, so
  // an empty missing list means the extra request would add nothing.
  const extraRequestWorthIt =
    extrasResolution.missingKinds.length > 0 &&
    pool.length > 0 &&
    extrasResolution.usedIds.size < pool.length;

  if (
    extraRequestWorthIt &&
    config.extraRequests > 0 &&
    requestsUsed < config.maxRequestsPerPlan &&
    !input.shouldStop?.()
  ) {
    const query = extrasQueryFor(input.destination.name, extrasResolution.missingKinds, input.nightlifeAllowed);
    if (query) {
      try {
        const extrasResult = await searchText({
          textQuery: query,
          signal: input.signal,
          kind: "extras",
        });
        requestsUsed += 1;
        resolvedExtras = fillExtrasFromResults(
          extrasResolution,
          extrasResult.places,
          extrasResolution.missingKinds,
        );
      } catch {
        assumptions.push("Google Places could not return the extra stops for this trip.");
      }
    }
  }

  const reservedIds = new Set(resolvedExtras.usedIds);
  const touristPool = pool.filter((place) => !reservedIds.has(place.placeId));
  const planned = buildPlannedDays(
    input.shape,
    touristPool,
    resolvedExtras.resolved,
    discoveryMode,
  );

  const backupPool = [
    ...planned.backups,
    ...touristPool.filter(
      (place) => !planned.used.some((used) => used.placeId === place.placeId),
    ),
  ];

  const fallback: PlacesFallback = tourist.failed
    ? "full"
    : planned.used.length < want
      ? "partial"
      : "none";

  const stats: PlaceRequestStats = {
    requestsUsed,
    fallback,
    sources: countPlaceSources(planned.used.map(toPublicPlace)),
  };

  return {
    shape: input.shape,
    days: planned.days,
    pool: touristPool,
    backups: backupPool,
    stats,
    assumptions,
  };
}
