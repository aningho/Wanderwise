import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  DENIED_FIELD_FIELDS,
  FOOD_PLACES_FIELD_MASK,
  foodFieldMask,
  hasDeniedFields,
  PLACES_FIELD_MASK,
  PlacesError,
  resetPlacesCoalescing,
  searchText,
  sortByVisits,
} from "@/lib/places/google-client";
import { clearProviderExhausted, resetPlacesUsage } from "@/lib/places/usage";

function jsonResponse(payload: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  } as Response;
}

const sampleResponse = {
  places: [
    {
      id: "place-a",
      displayName: { text: "Amber Fort", languageCode: "en" },
      rating: 4.6,
      userRatingCount: 21000,
      formattedAddress: "Devisinghpura, Amer, Jaipur",
      types: ["tourist_attraction", "historical_landmark", "point_of_interest"],
      primaryType: "tourist_attraction",
      location: { latitude: 26.9855, longitude: 75.8513 },
      businessStatus: "OPERATIONAL",
    },
    {
      id: "place-b",
      displayName: { text: "Hawa Mahal", languageCode: "en" },
      rating: 4.4,
      userRatingCount: 18000,
      formattedAddress: "Badi Choupad, Jaipur",
      types: ["tourist_attraction", "monument"],
      primaryType: "tourist_attraction",
    },
    {
      id: "place-c",
      displayName: { text: "A Cafe", languageCode: "en" },
      rating: 4.8,
      userRatingCount: 9000,
      types: ["cafe", "food"],
      primaryType: "cafe",
    },
  ],
  nextPageToken: "TOKEN",
};

describe("Google Places client", () => {
  beforeEach(() => {
    vi.stubEnv("GOOGLE_PLACES_API_KEY", "test-places-key");
    vi.stubEnv("PLACES_DAILY_LIMIT", "30");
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

  it("keeps the field mask inside the Enterprise tier", () => {
    expect(hasDeniedFields(PLACES_FIELD_MASK)).toEqual([]);
    for (const denied of DENIED_FIELD_FIELDS) {
      expect(PLACES_FIELD_MASK).not.toContain(`places.${denied}`);
    }
    expect(PLACES_FIELD_MASK).toContain("places.userRatingCount");
    expect(PLACES_FIELD_MASK).toContain("nextPageToken");
  });

  it("allows price fields for food only and keeps Atmosphere off by default", () => {
    expect(hasDeniedFields(FOOD_PLACES_FIELD_MASK)).toEqual(["priceLevel", "priceRange"]);
    expect(
      hasDeniedFields(FOOD_PLACES_FIELD_MASK, { allowPriceFields: true }),
    ).toEqual([]);
    expect(hasDeniedFields("places.servesVegetarianFood")).toEqual([
      "servesVegetarianFood",
    ]);
    expect(
      hasDeniedFields("places.servesVegetarianFood", {
        allowPriceFields: true,
        allowAtmosphere: true,
      }),
    ).toEqual([]);
    const atmosphereMask = foodFieldMask(true);
    expect(atmosphereMask).toContain("places.servesVegetarianFood");
    expect(
      hasDeniedFields(atmosphereMask, {
        allowPriceFields: true,
        allowAtmosphere: true,
      }),
    ).toEqual([]);
    expect(hasDeniedFields(atmosphereMask, { allowPriceFields: true })).toContain(
      "servesVegetarianFood",
    );
  });

  it("sends pageSize 20, the key header and the field mask", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(sampleResponse));
    vi.stubGlobal("fetch", fetchMock);

    const result = await searchText({ textQuery: "top tourist attractions in Jaipur", regionCode: "IN" });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://places.googleapis.com/v1/places:searchText");
    expect((init.headers as Record<string, string>)["X-Goog-Api-Key"]).toBe("test-places-key");
    expect((init.headers as Record<string, string>)["X-Goog-FieldMask"]).toBe(PLACES_FIELD_MASK);
    const body = JSON.parse(String(init.body));
    expect(body.pageSize).toBe(20);
    expect(body.languageCode).toBe("en");
    expect(body.regionCode).toBe("IN");
    expect(result.nextPageToken).toBe("TOKEN");
    expect(result.places.map((place) => place.name)).toEqual(["Amber Fort", "Hawa Mahal"]);
  });

  it("ranks by number of ratings and drops non-tourist types", () => {
    const ranked = sortByVisits([
      { placeId: "a", name: "A", rank: null, reviewsCount: 10, rating: 4.9, address: "", source: "google_places", generic: false, types: [], primaryType: null },
      { placeId: "b", name: "B", rank: null, reviewsCount: 20, rating: 4.1, address: "", source: "google_places", generic: false, types: [], primaryType: null },
      { placeId: "c", name: "C", rank: null, reviewsCount: 20, rating: 4.8, address: "", source: "google_places", generic: false, types: [], primaryType: null },
    ]);
    expect(ranked.map((place) => place.name)).toEqual(["C", "B", "A"]);
    expect(ranked.map((place) => place.rank)).toEqual([1, 2, 3]);
  });

  it("retries once on 5xx and gives up after the second failure", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: { message: "boom" } }, 500))
      .mockResolvedValueOnce(jsonResponse(sampleResponse));
    vi.stubGlobal("fetch", fetchMock);

    await searchText({ textQuery: "top tourist attractions in Jaipur" });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({ error: { message: "down" } }, 503)),
    );
    await expect(searchText({ textQuery: "top tourist attractions in Udaipur" })).rejects.toMatchObject({
      name: "PlacesError",
      reason: "server_error",
    });
  });

  it("never retries a 429 and pauses the provider", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ error: { message: "quota" } }, 429));
    vi.stubGlobal("fetch", fetchMock);

    await expect(searchText({ textQuery: "top tourist attractions in Jaipur" })).rejects.toBeInstanceOf(
      PlacesError,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await expect(searchText({ textQuery: "top tourist attractions in Agra" })).rejects.toMatchObject({
      reason: "exhausted",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("never retries a 400 or 403", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ error: { message: "bad" } }, 400));
    vi.stubGlobal("fetch", fetchMock);

    await expect(searchText({ textQuery: "x" })).rejects.toMatchObject({ reason: "bad_request" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("skips Google when no key is set", async () => {
    vi.stubEnv("GOOGLE_PLACES_API_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(searchText({ textQuery: "x" })).rejects.toMatchObject({ reason: "no_key" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("skips Google when the soft daily limit is reached", async () => {
    vi.stubEnv("PLACES_DAILY_LIMIT", "1");
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(sampleResponse));
    vi.stubGlobal("fetch", fetchMock);

    await searchText({ textQuery: "one" });
    await expect(searchText({ textQuery: "two" })).rejects.toMatchObject({
      reason: "daily_limit",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("coalesces identical in-flight requests into one Google call", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(sampleResponse));
    vi.stubGlobal("fetch", fetchMock);

    const [first, second] = await Promise.all([
      searchText({ textQuery: "top tourist attractions in Jaipur", regionCode: "IN" }),
      searchText({ textQuery: "top tourist attractions in Jaipur", regionCode: "IN" }),
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(first.places).toEqual(second.places);
  });
});
