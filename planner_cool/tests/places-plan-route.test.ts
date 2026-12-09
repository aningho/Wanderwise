import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The plan route asks the LLM gateway for text only, and expects text shaped
 * like lib/schemas/itinerary-text. These fakes stand in for the network.
 */
const placeIdsFromPayload = (payload: Record<string, unknown>) => {
  const days = (payload.days ?? []) as {
    day: number;
    stops: { id: string; name: string; tag?: string }[];
  }[];
  return days;
};

vi.mock("@/lib/llm/gateway", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/llm/gateway")>();
  return {
    ...actual,
    gatewayCapacity: vi.fn(async () => ({
      degraded: false,
      soonestAt: null,
      available: ["gemini-3.5-flash-lite"],
    })),
    callLLM: vi.fn(async (input: { payload: Record<string, unknown> }) => {
      const days = placeIdsFromPayload(input.payload);
      return {
        data: {
          destination: { summary: "A pink city trip.", whyChosen: "You chose it." },
          interestNotes: [],
          days: days.map((day) => ({
            day: day.day,
            title: `Day ${day.day} in Jaipur`,
            summary: "A calm day.",
            stops: day.stops
              .filter((stop) => !stop.tag)
              .map((stop) => ({
                placeId: stop.id,
                description: `A real description of ${stop.name} for this trip.`,
                tip: "A real stop.",
              })),
            mealSuggestions: ["Local breakfast", "Local lunch", "Local dinner", "Local snacks"],
          })),
        },
        modelUsed: "gemini-3.5-flash-lite",
        fromCache: false,
        degraded: false,
        degradedReason: null,
        usage: { inputTokens: 0, outputTokens: 0 },
      };
    }),
  };
});

vi.mock("@/lib/ai/research", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ai/research")>();
  return { ...actual, researchForPlan: vi.fn(async () => null) };
});

import { POST } from "@/app/api/plan/route";
import { resetPlacesCoalescing } from "@/lib/places/google-client";
import { clearProviderExhausted, resetPlacesUsage } from "@/lib/places/usage";

function jsonResponse(payload: unknown, status = 200): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => payload } as Response;
}

function routeRequest(): Request {
  return new Request("http://localhost/api/plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      request: { to: "Jaipur", days: 3, people: 2, pace: "Balanced" },
      destination: { name: "Jaipur", region: "Rajasthan", country: "India" },
    }),
  });
}

function googleResponse() {
  return jsonResponse({
    places: Array.from({ length: 12 }, (_, index) => ({
      id: `g${index + 1}`,
      displayName: { text: `Landmark ${index + 1}`, languageCode: "en" },
      rating: 4.5,
      userRatingCount: 20000 - index * 100,
      formattedAddress: `Landmark ${index + 1}, Jaipur`,
      types: ["tourist_attraction", "point_of_interest"],
      primaryType: "tourist_attraction",
      businessStatus: "OPERATIONAL",
      location: { latitude: 26.9 + index * 0.001, longitude: 75.8 + index * 0.001 },
    })),
  });
}

describe("/api/plan with Google Places", () => {
  beforeEach(() => {
    vi.stubEnv("GOOGLE_PLACES_API_KEY", "test-key");
    vi.stubEnv("GEMINI_API_KEY", "test-gemini");
    vi.stubEnv("TAVILY_API_KEY", "test-tavily");
    vi.stubEnv("MOCK_AI", "false");
    vi.stubEnv("PLACES_MIN_REVIEWS", "0");
    vi.stubEnv("PLACES_MIN_RATING", "0");
    vi.stubEnv("PLACES_MAX_REQUESTS_PER_PLAN", "3");
    resetPlacesUsage();
    clearProviderExhausted();
    resetPlacesCoalescing();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(googleResponse()));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    resetPlacesUsage();
    clearProviderExhausted();
    resetPlacesCoalescing();
  });

  it("returns a plan with real Google names, pool and request count", async () => {
    const response = await POST(routeRequest());
    expect(response.status).toBe(200);
    const body = await response.json();
    const plan = body.plan;

    expect(plan.placesRequestsUsed).toBe(1);
    expect(plan.placesFallback === "none" || plan.placesFallback === "partial").toBe(true);
    expect(plan.placePool).toBeDefined();
    expect(Array.isArray(plan.placePool)).toBe(true);
    expect(plan.placeSources.google_places).toBeGreaterThan(0);

    const touristStops = plan.days.flatMap((day: { items: { type: string; place: string; placeId?: string; reviewsCount?: number | null }[] }) =>
      day.items.filter((item) => item.type === "attraction"),
    );
    const names = touristStops.map((stop: { place: string }) => stop.place);
    expect(names.every((name: string) => name.startsWith("Landmark"))).toBe(true);
    expect(new Set(names).size).toBe(names.length);

    const dayOne = plan.days[0].items.filter(
      (item: { type: string }) => item.type === "attraction",
    );
    const allReviews = touristStops.map(
      (stop: { reviewsCount?: number | null }) => stop.reviewsCount ?? 0,
    );
    const dayOneBest = Math.max(
      ...dayOne.map((stop: { reviewsCount?: number | null }) => stop.reviewsCount ?? 0),
    );
    expect(dayOneBest).toBe(Math.max(...allReviews));
  });

  it("records the fallback source counts and honeypot ids", async () => {
    const response = await POST(routeRequest());
    expect(response.status).toBe(200);
    const body = await response.json();
    const touristStops = body.plan.days.flatMap(
      (day: { items: { type: string; placeId?: string }[] }) =>
        day.items.filter((item) => item.type === "attraction"),
    );
    expect(touristStops.every((stop: { placeId?: string }) => Boolean(stop.placeId))).toBe(true);
    expect(body.plan.placeSources.google_places).toBe(touristStops.length);
    expect(body.plan.placeSources.ai).toBe(0);
  });

  it("makes zero Google requests when regenerating from a saved pool", async () => {
    const first = await POST(routeRequest());
    const firstBody = await first.json();
    const fetchMock = global.fetch as unknown as ReturnType<typeof vi.fn>;
    const callsBeforeReuse = fetchMock.mock.calls.length;

    const reuseRequest = new Request("http://localhost/api/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        request: { to: "Jaipur", days: 3, people: 2, pace: "Balanced" },
        destination: { name: "Jaipur", region: "Rajasthan", country: "India" },
        reusePlan: { placePool: firstBody.plan.placePool },
      }),
    });
    const second = await POST(reuseRequest);
    expect(second.status).toBe(200);
    const secondBody = await second.json();
    const googleCalls = fetchMock.mock.calls.length - callsBeforeReuse;
    expect(googleCalls).toBe(0);
    expect(secondBody.plan.placesRequestsUsed).toBe(0);

    const reusedStops = secondBody.plan.days.flatMap(
      (day: { items: { type: string; place: string }[] }) =>
        day.items.filter((item) => item.type === "attraction"),
    );
    expect(new Set(reusedStops.map((stop: { place: string }) => stop.place)).size).toBe(
      reusedStops.length,
    );
    expect(reusedStops.every((stop: { place: string }) => stop.place.length > 0)).toBe(true);
    expect(secondBody.plan.days[0].items.filter(
      (item: { type: string }) => item.type === "attraction",
    ).length).toBeLessThanOrEqual(4);
  });

  it("still produces a plan when the Google key is missing and notes the fallback", async () => {
    vi.stubEnv("GOOGLE_PLACES_API_KEY", "");
    const response = await POST(routeRequest());
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.plan.days.length).toBeGreaterThan(0);
    expect(body.plan.placesRequestsUsed).toBe(0);
    expect(body.plan.placesFallback).not.toBe("none");
    expect(
      body.plan.assumptions.some((line: string) => /AI|Google Places/i.test(line)),
    ).toBe(true);
  });
});
