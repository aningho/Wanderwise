import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/ai/gemini", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ai/gemini")>();
  return {
    ...actual,
    isMockMode: () => false,
    generateStructured: vi.fn(async (input: { payload: Record<string, unknown> }) => {
      if ("missingPlaces" in input.payload) {
        return {
          data: {
            places: [
              { name: "Nahargarh Fort", reason: "A well-known viewpoint." },
              { name: "Jal Mahal", reason: "A well-known lake palace." },
              { name: "Albert Hall Museum", reason: "A well-known museum." },
            ],
          },
          sources: [],
          model: "mock",
          usage: { inputTokens: 0, outputTokens: 0 },
        };
      }
      const googlePlaces = input.payload.googlePlaces as
        | { days: { day: number; touristPlaces: { name: string; placeId: string }[] }[] }
        | undefined;
      const targets = input.payload.targets as { days?: number } | undefined;
      const fallbackDays = Array.from({ length: targets?.days ?? 2 }, (_, index) => ({
        day: index + 1,
        touristPlaces: [
          { name: ["Nahargarh Fort", "Jal Mahal", "Albert Hall Museum"][index % 3], placeId: `fallback-${index}` },
        ] as { name: string; placeId: string }[],
      }));
      const daysSource = googlePlaces?.days ? googlePlaces.days : fallbackDays;

      return {
        data: {
          destination: {
            name: "Jaipur",
            region: "Rajasthan",
            country: "India",
            lat: null,
            lng: null,
            summary: "A pink city trip.",
            whyChosen: "Fits a short balanced trip.",
          },
          assumptions: [],
          facts: { startDate: null, endDate: null, days: daysSource.length || 2, travellers: 2, tripType: "Round Trip" },
          days: daysSource.map((day) => ({
            day: day.day,
            date: null,
            title: `Day ${day.day} in Jaipur`,
            summary: "A calm day.",
            items: [
              ...day.touristPlaces.map((place, index) => ({
                id: `item-${day.day}-${index}`,
                startTime: index === 0 ? "09:30" : "15:00",
                endTime: index === 0 ? "11:00" : "16:30",
                place: place.name,
                type: "attraction",
                lat: null,
                lng: null,
                travelTimeToNext: null,
                transportMode: "Walking",
                cost: { amount: 0, currency: "INR", kind: "estimate" },
                tip: "A real stop.",
                alternatives: [],
                placeId: place.placeId,
                generic: false,
              })),
              {
                id: `meal-${day.day}`,
                startTime: "13:00",
                endTime: "14:00",
                place: "Lunch near the old city",
                type: "food",
                lat: null,
                lng: null,
                travelTimeToNext: null,
                transportMode: "Walking",
                cost: { amount: 300, currency: "INR", kind: "estimate" },
                tip: "Confirm ingredients.",
                alternatives: [],
              },
              {
                id: `meal-dinner-${day.day}`,
                startTime: "20:00",
                endTime: "21:15",
                place: "Dinner near the hotel",
                type: "food",
                lat: null,
                lng: null,
                travelTimeToNext: null,
                transportMode: "Walking",
                cost: { amount: 400, currency: "INR", kind: "estimate" },
                tip: "Confirm ingredients.",
                alternatives: [],
              },
            ],
          })),
          transport: {
            toDestination: { mode: "Train", duration: "6 h", cost: { amount: 1200, currency: "INR", kind: "estimate" }, notes: "" },
            fromDestination: { mode: "Train", duration: "6 h", cost: { amount: 1200, currency: "INR", kind: "estimate" }, notes: "" },
            local: [{ day: 1, mode: "Walking", notes: "", cost: { amount: 100, currency: "INR", kind: "estimate" } }],
          },
          accommodation: [
            { name: "A clean central stay", area: "Old city", style: "Balanced", pricePerNight: { amount: 3000, currency: "INR", kind: "estimate" }, why: "Central." },
          ],
          food: {
            perDay: [
              { day: 1, breakfast: "Local breakfast", lunch: "Lunch", dinner: "Dinner", snacks: "Snacks", mustTry: ["dal baati"], mealCost: { amount: 900, currency: "INR", kind: "estimate" }, flags: [], backup: "" },
            ],
            dietaryNotes: [],
          },
          budget: {
            style: "Balanced",
            currency: "INR",
            lines: [{ category: "Activities", perPerson: { amount: 1000, currency: "INR", kind: "estimate" }, groupTotal: { amount: 2000, currency: "INR", kind: "estimate" } }],
            totalPerPerson: { amount: 1100, currency: "INR", kind: "estimate" },
            totalGroup: { amount: 2200, currency: "INR", kind: "estimate" },
            emergencyReserve: { amount: 100, currency: "INR", kind: "estimate" },
            target: null,
            targetMode: null,
            status: "none",
            overBy: null,
            cutCosts: [],
          },
          safety: { weather: [], hazards: [], advisories: [], activityRisks: [], health: [], localLaws: [], emergencyNumbers: [], lastUpdated: "2026-12-06", sources: [] },
          documents: { checklist: [], visaNotes: "" },
          backupPlans: [],
          map: { center: null, pins: [] },
          sources: [],
        },
        sources: [],
        model: "mock",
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
