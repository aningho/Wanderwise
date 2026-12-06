import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { collectPlaces, touristQuery } from "@/lib/places/build-plan";
import { clampTripShape, deterministicShape } from "@/lib/places/shape";
import { clampShapeTouristCount } from "@/lib/places/request-plan";
import type { ShapeRequest } from "@/lib/places/shape";
import { resetPlacesCoalescing } from "@/lib/places/google-client";
import { clearProviderExhausted, resetPlacesUsage } from "@/lib/places/usage";
import type { DayShape, TripShape } from "@/lib/places/types";

function jsonResponse(payload: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  } as Response;
}

function googlePlace(id: string, name: string, reviews: number) {
  return {
    id,
    displayName: { text: name, languageCode: "en" },
    rating: 4.5,
    userRatingCount: reviews,
    formattedAddress: `${name}, Jaipur`,
    types: ["tourist_attraction", "point_of_interest"],
    primaryType: "tourist_attraction",
    businessStatus: "OPERATIONAL",
    location: { latitude: 26.9 + Math.random() * 0.1, longitude: 75.8 + Math.random() * 0.1 },
  };
}

function shapeWithQuota(quotas: number[]): TripShape {
  return {
    days: quotas.map((touristPlaces, index) => ({
      day: index + 1,
      availability: "full",
      touristPlaces,
      extras: [],
    })),
    notes: "",
  };
}

function request(): ShapeRequest {
  return {
    destination: "Jaipur",
    days: 4,
    pace: "Balanced",
    interests: [],
    ageGroups: [],
    withKids: false,
    withSeniors: false,
    wantsNightlife: false,
    freeText: "",
    today: "2026-12-06",
  };
}

describe("request planning and collection", () => {
  beforeEach(() => {
    vi.stubEnv("GOOGLE_PLACES_API_KEY", "test-key");
    vi.stubEnv("PLACES_DAILY_LIMIT", "30");
    vi.stubEnv("PLACES_MAX_REQUESTS_PER_PLAN", "3");
    vi.stubEnv("PLACES_MIN_REVIEWS", "0");
    vi.stubEnv("PLACES_MIN_RATING", "0");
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

  it("uses exactly one Google request for 16 wanted places", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        places: Array.from({ length: 20 }, (_, index) => googlePlace(`p${index}`, `Place ${index}`, 20000 - index * 100)),
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const built = await collectPlaces({
      request: { to: "Jaipur", days: 4 },
      destination: { name: "Jaipur" },
      shape: shapeWithQuota([4, 4, 4, 4]),
      nightlifeAllowed: false,
      ageRule: "adults",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(built.stats.requestsUsed).toBe(1);
    expect(built.stats.fallback).toBe("none");
    expect(built.days.flatMap((day) => day.places)).toHaveLength(16);
    const names = built.days.flatMap((day) => day.places.map((place) => place.name));
    expect(new Set(names).size).toBe(names.length);
  });

  it("uses at most two requests for 26 wanted places", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          places: Array.from({ length: 20 }, (_, index) => googlePlace(`a${index}`, `Place ${index}`, 9000 - index)),
          nextPageToken: "PAGE2",
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          places: Array.from({ length: 20 }, (_, index) => googlePlace(`b${index}`, `Other ${index}`, 8000 - index)),
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const built = await collectPlaces({
      request: { to: "Jaipur", days: 6 },
      destination: { name: "Jaipur" },
      shape: shapeWithQuota([2, 5, 5, 5, 5, 4]),
      nightlifeAllowed: false,
      ageRule: "adults",
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(built.stats.requestsUsed).toBe(2);
    expect(built.days.flatMap((day) => day.places).length).toBeLessThanOrEqual(26);
  });

  it("makes no request when nothing is wanted", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const built = await collectPlaces({
      request: { to: "Jaipur", days: 1 },
      destination: { name: "Jaipur" },
      shape: { days: [{ day: 1, availability: "full", touristPlaces: 0, extras: [] }], notes: "" },
      nightlifeAllowed: false,
      ageRule: "adults",
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(built.stats.requestsUsed).toBe(0);
  });

  it("builds the tourist query from name, region and country", () => {
    expect(touristQuery({ name: "Jaipur", region: "Rajasthan", country: "India" })).toBe(
      "top tourist attractions in Jaipur, Rajasthan, India",
    );
  });

  it("returns a full fallback when Google fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ error: { code: 403 } }, 403)));

    const built = await collectPlaces({
      request: { to: "Jaipur", days: 2 },
      destination: { name: "Jaipur" },
      shape: shapeWithQuota([2, 3]),
      nightlifeAllowed: false,
      ageRule: "adults",
    });

    expect(built.stats.fallback).toBe("full");
    expect(built.days.flatMap((day) => day.places)).toHaveLength(0);
  });
});

describe("shape quota helpers", () => {
  beforeEach(() => {
    vi.stubEnv("GOOGLE_PLACES_API_KEY", "test-key");
    vi.stubEnv("PLACES_DAILY_LIMIT", "30");
    vi.stubEnv("PLACES_MAX_REQUESTS_PER_PLAN", "3");
    vi.stubEnv("PLACES_MIN_REVIEWS", "0");
    vi.stubEnv("PLACES_MIN_RATING", "0");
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

  it("keeps 16 places as 4 per day for four days", () => {
    const clamped = clampTripShape(shapeWithQuota([4, 4, 4, 4]), request());
    expect(clamped.days.map((day) => day.touristPlaces)).toEqual([2, 4, 4, 2]);
    expect(clamped.days.reduce((sum, day) => sum + day.touristPlaces, 0)).toBe(12);
  });

  it("never lets extras push a day over capacity", () => {
    const day: DayShape = {
      day: 2,
      availability: "full",
      touristPlaces: 5,
      extras: [
        { kind: "mall", reason: "" },
        { kind: "market", reason: "" },
      ],
    };
    expect(clampShapeTouristCount(day.touristPlaces, day.extras.length, 4)).toBe(2);
  });

  it("uses the deterministic shape when there is no key", () => {
    const shape = deterministicShape(request());
    expect(shape.days).toHaveLength(4);
    expect(shape.days.map((day) => day.touristPlaces)).toEqual([2, 4, 4, 2]);
  });

  it("caps the per-plan request count", async () => {
    vi.stubEnv("PLACES_MAX_REQUESTS_PER_PLAN", "1");
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        places: Array.from({ length: 20 }, (_, index) => googlePlace(`c${index}`, `Only ${index}`, 100)),
        nextPageToken: "MORE",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const built = await collectPlaces({
      request: { to: "Jaipur", days: 4 },
      destination: { name: "Jaipur" },
      shape: shapeWithQuota([4, 4, 4, 4]),
      nightlifeAllowed: false,
      ageRule: "adults",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(built.stats.requestsUsed).toBe(1);
  });
});
