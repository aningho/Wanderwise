import { isFoodCandidate } from "@/lib/food/categories";
import { classifyPlace } from "@/lib/places/categories";
import { placesConfig } from "@/lib/places/env";
import { googleTextSearchSchema, type GooglePlace } from "@/lib/places/schemas";
import type {
  LocationPoint,
  PlacePoolItem,
  PlaceSearchKind,
  PlaceSearchResult,
} from "@/lib/places/types";
import {
  consumeDailyRequest,
  isProviderExhausted,
  markProviderExhausted,
} from "@/lib/places/usage";

const TEXT_SEARCH_URL = "https://places.googleapis.com/v1/places:searchText";

export const PLACES_FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.rating",
  "places.userRatingCount",
  "places.formattedAddress",
  "places.types",
  "places.primaryType",
  "places.location",
  "places.businessStatus",
  "places.regularOpeningHours",
  "nextPageToken",
].join(",");

export const FOOD_PLACES_FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.rating",
  "places.userRatingCount",
  "places.formattedAddress",
  "places.types",
  "places.primaryType",
  "places.location",
  "places.priceLevel",
  "places.priceRange",
  "places.businessStatus",
].join(",");

export const PRICE_FIELD_FIELDS = ["priceLevel", "priceRange"] as const;

export const FOOD_ATMOSPHERE_FIELDS = [
  "places.servesVegetarianFood",
  "places.servesBreakfast",
  "places.servesLunch",
  "places.servesDinner",
  "places.delivery",
  "places.outdoorSeating",
];

export function foodFieldMask(atmosphere: boolean): string {
  return atmosphere
    ? `${FOOD_PLACES_FIELD_MASK},${FOOD_ATMOSPHERE_FIELDS.join(",")}`
    : FOOD_PLACES_FIELD_MASK;
}

export const DENIED_FIELD_FIELDS = [
  "reviews",
  "editorialSummary",
  "generativeSummary",
  "reviewSummary",
  "neighborhoodSummary",
  "delivery",
  "outdoorSeating",
  "goodForChildren",
  "goodForGroups",
  "liveMusic",
  "servesVegetarianFood",
  "takeout",
  "dineIn",
  "allowsDogs",
  "menuForChildren",
  "paymentOptions",
  "parkingOptions",
  "restroom",
  "reservable",
  "curbsidePickup",
  "servesBeer",
  "servesWine",
  "servesBrunch",
  "servesCocktails",
  "servesDessert",
  "servesCoffee",
  "photos",
  "websiteUri",
  "nationalPhoneNumber",
  "internationalPhoneNumber",
] as const;

export function hasDeniedFields(
  fieldMask: string,
  options: { allowPriceFields?: boolean; allowAtmosphere?: boolean } = {},
): string[] {
  const requested = fieldMask
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => entry.replace(/^places\./, ""));
  const priceDenied = options.allowPriceFields
    ? []
    : requested.filter((field) =>
        PRICE_FIELD_FIELDS.includes(field as (typeof PRICE_FIELD_FIELDS)[number]),
      );
  if (options.allowAtmosphere) return priceDenied;
  const denied = DENIED_FIELD_FIELDS.filter((field) => requested.includes(field));
  return [...denied, ...priceDenied];
}

export type PlacesErrorReason =
  | "no_key"
  | "daily_limit"
  | "exhausted"
  | "bad_request"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "rate_limited"
  | "server_error"
  | "network"
  | "invalid_response";

export class PlacesError extends Error {
  reason: PlacesErrorReason;
  status: number | null;

  constructor(reason: PlacesErrorReason, message: string, status: number | null = null) {
    super(message);
    this.name = "PlacesError";
    this.reason = reason;
    this.status = status;
  }
}

export type SearchInput = {
  textQuery: string;
  pageToken?: string;
  regionCode?: string;
  kind?: PlaceSearchKind;
  fieldMask?: string;
  includedType?: string;
  strictTypeFiltering?: boolean;
  signal?: AbortSignal;
  timeoutMs?: number;
};

type RawSearch = {
  items: GooglePlace[];
  nextPageToken: string | null;
};

function withTimeout(signal?: AbortSignal, timeoutMs = 10_000): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  if (!signal) return timeout;
  if (typeof AbortSignal.any !== "function") return signal;
  return AbortSignal.any([signal, timeout]);
}

function mapHttpError(status: number, body: unknown): PlacesError {
  const googleMessage =
    body && typeof body === "object" && "error" in body
      ? String(
          (body as { error?: { message?: unknown } }).error?.message ?? "",
        ).slice(0, 300)
      : "";

  if (status === 400) {
    return new PlacesError(
      "bad_request",
      `Google Places rejected the query. ${googleMessage}`,
      status,
    );
  }
  if (status === 401 || status === 403) {
    return new PlacesError(
      "unauthorized",
      `Google Places rejected the API key or does not allow this request. ${googleMessage}`,
      status,
    );
  }
  if (status === 404) {
    return new PlacesError("not_found", "Google Places endpoint was not found.", status);
  }
  if (status === 429) {
    return new PlacesError(
      "rate_limited",
      "Google Places quota or rate limit was reached.",
      status,
    );
  }
  return new PlacesError("server_error", "Google Places is unavailable.", status);
}

async function requestOnce(input: SearchInput): Promise<RawSearch> {
  const config = placesConfig();
  if (!config.apiKey) {
    throw new PlacesError("no_key", "GOOGLE_PLACES_API_KEY is not set.");
  }

  const body: Record<string, unknown> = {
    textQuery: input.textQuery,
    pageSize: 20,
    languageCode: "en",
  };
  if (input.regionCode) body.regionCode = input.regionCode;
  if (input.pageToken) body.pageToken = input.pageToken;
  if (input.includedType) body.includedType = input.includedType;
  if (input.strictTypeFiltering) body.strictTypeFiltering = true;

  let response: Response;
  try {
    response = await fetch(TEXT_SEARCH_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": config.apiKey,
        "X-Goog-FieldMask": input.fieldMask ?? PLACES_FIELD_MASK,
      },
      body: JSON.stringify(body),
      signal: withTimeout(input.signal, input.timeoutMs),
    });
  } catch {
    throw new PlacesError(
      "network",
      "Could not reach Google Places. Check the server network.",
    );
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw mapHttpError(response.status, payload);
  }

  const parsed = googleTextSearchSchema.safeParse(payload);
  if (!parsed.success) {
    throw new PlacesError("invalid_response", "Google Places returned an unexpected shape.");
  }

  return {
    items: parsed.data.places ?? [],
    nextPageToken: parsed.data.nextPageToken ?? null,
  };
}

function moneyToNumber(
  money: { units?: string | number; nanos?: number } | undefined,
): number | null {
  if (!money) return null;
  const units = Number(money.units ?? 0);
  const nanos = Number(money.nanos ?? 0);
  if (!Number.isFinite(units) || !Number.isFinite(nanos)) return null;
  const value = units + nanos / 1_000_000_000;
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function toPoolItem(raw: GooglePlace): PlacePoolItem {
  const openingHours = raw.regularOpeningHours?.weekdayDescriptions;
  const location: LocationPoint | null =
    raw.location &&
    Number.isFinite(raw.location.latitude) &&
    Number.isFinite(raw.location.longitude)
      ? { lat: raw.location.latitude, lng: raw.location.longitude }
      : null;
  const priceMin = moneyToNumber(raw.priceRange?.startPrice);
  const priceMax = moneyToNumber(raw.priceRange?.endPrice);
  const priceCurrency =
    raw.priceRange?.startPrice?.currencyCode ?? raw.priceRange?.endPrice?.currencyCode;
  const priceRange =
    priceMin !== null || priceMax !== null || priceCurrency
      ? {
          ...(priceMin !== null ? { min: priceMin } : {}),
          ...(priceMax !== null ? { max: priceMax } : {}),
          ...(priceCurrency ? { currency: priceCurrency } : {}),
        }
      : null;

  return {
    placeId: raw.id,
    name: raw.displayName.text,
    rank: null,
    reviewsCount: raw.userRatingCount ?? null,
    rating: raw.rating ?? null,
    address: raw.formattedAddress ?? "",
    source: "google_places",
    generic: false,
    types: raw.types ?? [],
    primaryType: raw.primaryType ?? null,
    businessStatus: raw.businessStatus ?? null,
    location: location ?? undefined,
    openingHours: openingHours?.length ? openingHours : undefined,
    priceLevel: raw.priceLevel ?? null,
    priceRange,
  };
}

export function toPublicPlace(item: PlacePoolItem): Omit<PlacePoolItem, "location"> {
  const { placeId, name, rank, reviewsCount, rating, address, source, generic, types, primaryType, openingHours } = item;
  return { placeId, name, rank, reviewsCount, rating, address, source, generic, types, primaryType, openingHours };
}

export function sortByVisits(items: PlacePoolItem[]): PlacePoolItem[] {
  return [...items]
    .sort((a, b) => {
      const reviews = (b.reviewsCount ?? 0) - (a.reviewsCount ?? 0);
      if (reviews !== 0) return reviews;
      return (b.rating ?? 0) - (a.rating ?? 0);
    })
    .map((item, index) => ({ ...item, rank: index + 1 }));
}

export function usableForKind(item: PlacePoolItem, kind: PlaceSearchKind): boolean {
  if (kind === "food") {
    return isFoodCandidate({
      name: item.name,
      types: item.types,
      primaryType: item.primaryType,
    });
  }
  const classified = classifyPlace(item.types, item.primaryType);
  if (kind === "tourist") return classified === "tourist";
  return classified !== "skip";
}

const inFlight = new Map<string, Promise<RawSearch>>();

function coalesceKey(input: SearchInput): string {
  return JSON.stringify({
    query: input.textQuery,
    pageToken: input.pageToken ?? null,
    region: input.regionCode ?? null,
    fieldMask: input.fieldMask ?? null,
    includedType: input.includedType ?? null,
    strictTypeFiltering: Boolean(input.strictTypeFiltering),
  });
}

async function searchRaw(input: SearchInput): Promise<RawSearch> {
  const config = placesConfig();
  if (!config.apiKey) throw new PlacesError("no_key", "GOOGLE_PLACES_API_KEY is not set.");
  if (isProviderExhausted()) {
    throw new PlacesError(
      "exhausted",
      "Google Places is paused after a quota error for ten minutes.",
    );
  }

  const key = coalesceKey(input);
  const existing = inFlight.get(key);
  if (existing) return existing;

  const attempt = async (): Promise<RawSearch> => {
    const ticket = await consumeDailyRequest(config.dailyLimit);
    if (!ticket.ok) {
      throw new PlacesError(
        "daily_limit",
        "The daily Google Places request limit was reached.",
      );
    }

    try {
      return await requestOnce(input);
    } catch (error) {
      if (!(error instanceof PlacesError)) throw error;
      if (error.reason === "rate_limited") {
        markProviderExhausted();
        throw error;
      }
      if (error.reason === "server_error" || error.reason === "network") {
        return requestOnce(input);
      }
      throw error;
    }
  };

  const promise = attempt().finally(() => {
    inFlight.delete(key);
  });
  inFlight.set(key, promise);
  return promise;
}

export async function searchText(input: SearchInput): Promise<PlaceSearchResult> {
  const raw = await searchRaw(input);
  const kind: PlaceSearchKind = input.kind ?? "tourist";
  const seen = new Set<string>();
  const items: PlacePoolItem[] = [];

  for (const place of raw.items) {
    if (!place.id || !place.displayName?.text) continue;
    if (seen.has(place.id)) continue;
    seen.add(place.id);
    items.push(toPoolItem(place));
  }

  return {
    places: sortByVisits(items.filter((item) => usableForKind(item, kind))),
    nextPageToken: raw.nextPageToken,
    kind,
  };
}

export function resetPlacesCoalescing(): void {
  inFlight.clear();
}

export function assertFieldMaskSafe(): void {
  const denied = hasDeniedFields(PLACES_FIELD_MASK);
  if (denied.length) {
    throw new Error(`Field mask contains Atmosphere-tier fields: ${denied.join(", ")}`);
  }
}
