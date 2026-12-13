import { todayISO } from "@/lib/dates";
import {
  cuisineFromTypes,
  dietaryTagsFor,
  isFoodCandidate,
  normalizeFoodText,
} from "@/lib/food/categories";
import type {
  FoodCandidate,
  FoodPriceLocal,
  FoodSearchInput,
  FoodSearchResult,
} from "@/lib/food/types";
import { placesConfig } from "@/lib/places/env";
import { foodFieldMask, searchText } from "@/lib/places/google-client";
import type { PlacePoolItem } from "@/lib/places/types";
import { buildFoodQueries } from "@/lib/places/food-queries";

export function foodMapsUrl(name: string, city: string, placeId: string): string {
  const query = encodeURIComponent(`${name} ${city}`);
  return `https://www.google.com/maps/search/?api=1&query=${query}&query_place_id=${encodeURIComponent(placeId)}&utm_source=wanderwise`;
}

function shouldRun(input: FoodSearchInput): boolean {
  const config = placesConfig();
  if (config.foodMode === "off" || !config.apiKey) return false;
  if (config.foodMode === "all") return true;
  return input.isForeign && Boolean(input.iso2);
}

function score(place: PlacePoolItem): number {
  return Math.log1p(place.reviewsCount ?? 0) + (place.rating ?? 0) * 2;
}

function qualityThresholds(minRating: number, minReviews: number) {
  return [
    { rating: minRating, reviews: minReviews },
    {
      rating: Math.max(3.2, Math.round((minRating - 0.3) * 10) / 10),
      reviews: Math.max(8, Math.round(minReviews * 0.5)),
    },
    { rating: 3.0, reviews: 0 },
  ];
}

function dedupeFoodPlaces(places: PlacePoolItem[]): PlacePoolItem[] {
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const kept: PlacePoolItem[] = [];
  for (const place of places) {
    if (!place.placeId || !place.name) continue;
    const nameKey = normalizeFoodText(place.name);
    if (seenIds.has(place.placeId) || seenNames.has(nameKey)) continue;
    seenIds.add(place.placeId);
    seenNames.add(nameKey);
    kept.push(place);
  }
  return kept;
}

function cleanFoodPlaces(
  places: PlacePoolItem[],
  target: number,
  minRating: number,
  minReviews: number,
): PlacePoolItem[] {
  const open = dedupeFoodPlaces(
    places.filter(
      (place) =>
        place.businessStatus !== "CLOSED_PERMANENTLY" &&
        place.businessStatus !== "CLOSED_TEMPORARILY" &&
        isFoodCandidate({
          name: place.name,
          types: place.types,
          primaryType: place.primaryType,
        }),
    ),
  );
  let kept: PlacePoolItem[] = [];
  for (const threshold of qualityThresholds(minRating, minReviews)) {
    kept = open.filter(
      (place) =>
        (place.rating ?? 0) >= threshold.rating &&
        (place.reviewsCount ?? 0) >= threshold.reviews,
    );
    if (kept.length >= target) break;
  }
  if (!kept.length) kept = open;
  return kept.sort((a, b) => score(b) - score(a));
}

function priceLocalFor(place: PlacePoolItem, fallbackCurrency: string | null): FoodPriceLocal | null {
  const range = place.priceRange;
  if (!range || (range.min === undefined && range.max === undefined)) return null;
  const currency = range.currency ?? fallbackCurrency;
  if (!currency) return null;
  return {
    ...(range.min !== undefined ? { min: range.min } : {}),
    ...(range.max !== undefined ? { max: range.max } : {}),
    currency,
  };
}

export function foodCandidateFromPlace(
  place: PlacePoolItem,
  input: Pick<FoodSearchInput, "city" | "currency" | "foodPreference" | "dietaryRestriction">,
): FoodCandidate {
  const priceLocal = priceLocalFor(place, input.currency);
  return {
    id: `google-${place.placeId}`,
    name: place.name,
    source: "google_places",
    placeId: place.placeId,
    area: place.address || null,
    cuisine: cuisineFromTypes(place.types, place.primaryType),
    types: place.types,
    rating: place.rating,
    ratingCount: place.reviewsCount,
    priceLevel: place.priceLevel ?? null,
    priceLocal,
    priceUnit: priceLocal ? "per_person" : "unknown",
    priceStatus: priceLocal ? "found" : "na",
    dietaryTags: dietaryTagsFor(place, input.foodPreference, input.dietaryRestriction),
    mapsUrl: foodMapsUrl(place.name, input.city, place.placeId),
    sourceName: "Google Places",
    sourceUrl: null,
    checkedAt: todayISO(),
    ...(place.location ? { location: place.location } : {}),
  };
}

export async function searchFoodPlaces(input: FoodSearchInput): Promise<FoodSearchResult> {
  const config = placesConfig();
  if (!shouldRun(input)) {
    return { candidates: [], requestsUsed: 0, mode: config.foodMode, issue: null };
  }
  if (input.shouldStop?.()) {
    return { candidates: [], requestsUsed: 0, mode: config.foodMode, issue: "client disconnected" };
  }
  if (config.foodMaxRequestsPerPlan <= 0) {
    return { candidates: [], requestsUsed: 0, mode: config.foodMode, issue: "food request cap is zero" };
  }

  const target = Math.max(1, Math.ceil(4 * Math.max(1, input.foodDays) * 1.3));
  const queries = buildFoodQueries(input);
  const fieldMask = foodFieldMask(config.foodAtmosphere);
  let requestsUsed = 0;
  let issue: string | null = null;
  let places: PlacePoolItem[] = [];

  try {
    requestsUsed += 1;
    const first = await searchText({
      textQuery: queries.first,
      regionCode: input.iso2 ?? undefined,
      kind: "food",
      fieldMask,
      timeoutMs: 10_000,
    });
    places = cleanFoodPlaces(first.places, target, config.foodMinRating, config.foodMinReviews);
  } catch (error) {
    issue = error instanceof Error ? error.message : "food search failed";
    return { candidates: [], requestsUsed, mode: config.foodMode, issue };
  }

  if (
    places.length < target &&
    requestsUsed < config.foodMaxRequestsPerPlan &&
    !input.shouldStop?.()
  ) {
    try {
      requestsUsed += 1;
      const second = await searchText({
        textQuery: queries.second,
        regionCode: input.iso2 ?? undefined,
        kind: "food",
        fieldMask,
        timeoutMs: 10_000,
      });
      places = cleanFoodPlaces(
        [...places, ...second.places],
        target,
        config.foodMinRating,
        config.foodMinReviews,
      );
    } catch (error) {
      issue = error instanceof Error ? error.message : "second food search failed";
    }
  }

  return {
    candidates: places.map((place) => foodCandidateFromPlace(place, input)),
    requestsUsed,
    mode: config.foodMode,
    issue,
  };
}

export function foodCandidateKey(candidate: FoodCandidate): string {
  return candidate.placeId ?? normalizeFoodText(candidate.name);
}
