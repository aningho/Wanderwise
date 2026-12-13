import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FOOD_PLACES_FIELD_MASK, resetPlacesCoalescing } from "@/lib/places/google-client";
import { searchFoodPlaces } from "@/lib/places/food";
import { publicFoodCandidate } from "@/lib/food/types";
import { clearProviderExhausted, resetPlacesUsage } from "@/lib/places/usage";

function jsonResponse(payload: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  } as Response;
}

function rawFoodPlace(index: number, withRange = true, onlyLevel = false) {
  return {
    id: `food-${index}`,
    displayName: { text: `Singapore Food Place ${index}`, languageCode: "en" },
    rating: 4.2,
    userRatingCount: 1000 + index,
    formattedAddress: `${index} Food Street, Singapore`,
    types: ["restaurant", "food", "point_of_interest"],
    primaryType: "restaurant",
    businessStatus: "OPERATIONAL",
    location: { latitude: 1.28 + index * 0.001, longitude: 103.85 + index * 0.001 },
    priceLevel: "PRICE_LEVEL_MODERATE",
    ...(onlyLevel
      ? {}
      : withRange
        ? {
            priceRange: {
              startPrice: { currencyCode: "SGD", units: "10", nanos: 0 },
              endPrice: { currencyCode: "SGD", units: "20", nanos: 0 },
            },
          }
        : {}),
  };
}

function foodResponse(count: number) {
  return jsonResponse({
    places: Array.from({ length: count }, (_, index) => rawFoodPlace(index + 1)),
  });
}

function input(overrides: Record<string, unknown> = {}) {
  return {
    city: "Singapore",
    country: "Singapore",
    iso2: "SG",
    currency: "SGD",
    foodDays: 3,
    isForeign: true,
    ...overrides,
  };
}

beforeEach(() => {
  vi.stubEnv("GOOGLE_PLACES_API_KEY", "test-places-key");
  vi.stubEnv("PLACES_DAILY_LIMIT", "30");
  vi.stubEnv("PLACES_FOOD_MODE", "foreign");
  vi.stubEnv("PLACES_FOOD_MAX_REQUESTS_PER_PLAN", "2");
  vi.stubEnv("PLACES_FOOD_MIN_RATING", "0");
  vi.stubEnv("PLACES_FOOD_MIN_REVIEWS", "0");
  resetPlacesUsage();
  clearProviderExhausted();
  resetPlacesCoalescing();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  resetPlacesUsage();
  clearProviderExhausted();
  resetPlacesCoalescing();
});

describe("Google Places food search", () => {
  it("uses the exact food field mask and one request when candidates are enough", async () => {
    const fetchMock = vi.fn().mockResolvedValue(foodResponse(20));
    vi.stubGlobal("fetch", fetchMock);

    const result = await searchFoodPlaces(input());

    expect(result.requestsUsed).toBe(1);
    expect(result.candidates.length).toBeGreaterThanOrEqual(16);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>)["X-Goog-FieldMask"]).toBe(
      FOOD_PLACES_FIELD_MASK,
    );
    const body = JSON.parse(String(init.body));
    expect(body.pageSize).toBe(20);
    expect(body.regionCode).toBe("SG");
  });

  it("makes a second request only when the pool is short", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(foodResponse(4)));

    const result = await searchFoodPlaces(input());

    expect(result.requestsUsed).toBe(2);
  });

  it("respects the per-plan cap", async () => {
    vi.stubEnv("PLACES_FOOD_MAX_REQUESTS_PER_PLAN", "1");
    const fetchMock = vi.fn().mockResolvedValue(foodResponse(4));
    vi.stubGlobal("fetch", fetchMock);

    const result = await searchFoodPlaces(input());

    expect(result.requestsUsed).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("skips the search when the mode or country does not allow it", async () => {
    const fetchMock = vi.fn().mockResolvedValue(foodResponse(20));
    vi.stubGlobal("fetch", fetchMock);

    vi.stubEnv("PLACES_FOOD_MODE", "off");
    expect((await searchFoodPlaces(input())).requestsUsed).toBe(0);

    vi.stubEnv("PLACES_FOOD_MODE", "foreign");
    expect((await searchFoodPlaces(input({ isForeign: false }))).requestsUsed).toBe(0);

    vi.stubEnv("PLACES_FOOD_MODE", "all");
    expect((await searchFoodPlaces(input({ isForeign: false }))).requestsUsed).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("maps priceRange and priceLevel honestly", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse({
          places: [
            rawFoodPlace(1),
            rawFoodPlace(2, false, true),
            ...Array.from({ length: 18 }, (_, index) => rawFoodPlace(index + 3)),
          ],
        }),
      ),
    );

    const result = await searchFoodPlaces(input());
    const ranged = result.candidates.find((candidate) => candidate.placeId === "food-1");
    const levelOnly = result.candidates.find((candidate) => candidate.placeId === "food-2");

    expect(ranged?.priceStatus).toBe("found");
    expect(ranged?.priceLocal).toEqual({ min: 10, max: 20, currency: "SGD" });
    expect(ranged?.priceUnit).toBe("per_person");
    expect(levelOnly?.priceStatus).toBe("na");
    expect(levelOnly?.priceLevel).toBe("PRICE_LEVEL_MODERATE");
    expect(levelOnly?.priceLocal).toBeNull();
  });

  it("builds a Maps link and strips coordinates from the public shape", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(foodResponse(20)));
    const result = await searchFoodPlaces(input());
    const candidate = result.candidates[0];

    expect(candidate.mapsUrl).toContain("https://www.google.com/maps/search/?api=1");
    expect(candidate.mapsUrl).toContain("query_place_id=");
    expect(candidate.mapsUrl).toContain("utm_source=wanderwise");
    expect(candidate.location).toBeDefined();
    expect("location" in publicFoodCandidate(candidate)).toBe(false);
  });

  it("does not retry a 429", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ error: {} }, 429));
    vi.stubGlobal("fetch", fetchMock);

    const result = await searchFoodPlaces(input());

    expect(result.requestsUsed).toBe(1);
    expect(result.candidates).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
