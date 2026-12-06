import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/ai/gemini", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ai/gemini")>();
  return {
    ...actual,
    isMockMode: () => false,
    generateStructured: vi.fn(async (input: { payload: Record<string, unknown> }) => {
      if ("missingPlaces" in input.payload) {
        return { data: { places: [] }, sources: [], model: "mock", usage: { inputTokens: 0, outputTokens: 0 } };
      }
      const googlePlaces = input.payload.googlePlaces as
        | { days: { day: number; touristPlaces: { name: string; placeId: string }[] }[] }
        | undefined;
      const targets = input.payload.targets as { days?: number } | undefined;
      const daysSource =
        googlePlaces?.days ??
        Array.from({ length: targets?.days ?? 2 }, (_, index) => ({
          day: index + 1,
          touristPlaces: [] as { name: string; placeId: string }[],
        }));
      return {
        data: {
          destination: {
            name: "Kolkata",
            region: "West Bengal",
            country: "India",
            lat: null,
            lng: null,
            summary: "A city trip.",
            whyChosen: "Fits.",
          },
          assumptions: [],
          facts: { startDate: null, endDate: null, days: daysSource.length, travellers: 2, tripType: "Round Trip" },
          days: daysSource.map((day) => ({
            day: day.day,
            date: null,
            title: `Day ${day.day}`,
            summary: "A day.",
            items: [
              ...day.touristPlaces.map((place, index) => ({
                id: `a-${day.day}-${index}`,
                startTime: "10:00",
                endTime: "11:00",
                place: place.name,
                type: "attraction",
                lat: null,
                lng: null,
                travelTimeToNext: null,
                transportMode: "Walking",
                cost: { amount: 0, currency: "INR", kind: "estimate" },
                tip: "Real stop.",
                alternatives: [],
                placeId: place.placeId,
                generic: false,
              })),
              {
                id: `f-${day.day}`,
                startTime: "13:00",
                endTime: "14:00",
                place: "Local lunch",
                type: "food",
                lat: null,
                lng: null,
                travelTimeToNext: null,
                transportMode: "Walking",
                cost: { amount: 300, currency: "INR", kind: "estimate" },
                tip: "Ask about ingredients.",
                alternatives: [],
              },
              {
                id: `f2-${day.day}`,
                startTime: "20:00",
                endTime: "21:00",
                place: "Local dinner",
                type: "food",
                lat: null,
                lng: null,
                travelTimeToNext: null,
                transportMode: "Walking",
                cost: { amount: 400, currency: "INR", kind: "estimate" },
                tip: "Ask about ingredients.",
                alternatives: [],
              },
            ],
          })),
          transport: {
            toDestination: { mode: "Flight", duration: "4h", cost: { amount: 5000, currency: "INR", kind: "estimate" }, notes: "" },
            fromDestination: { mode: "Flight", duration: "4h", cost: { amount: 5000, currency: "INR", kind: "estimate" }, notes: "" },
            local: [],
          },
          accommodation: [],
          food: {
            perDay: daysSource.map((day) => ({
              day: day.day,
              breakfast: "Local",
              lunch: "Local",
              dinner: "Local",
              snacks: "Local",
              mustTry: ["macher jhol"],
              mealCost: { amount: 900, currency: "INR", kind: "estimate" },
              flags: [],
              backup: "",
            })),
            dietaryNotes: [],
          },
          budget: {
            style: "Balanced",
            currency: "INR",
            lines: [],
            totalPerPerson: { amount: 0, currency: "INR", kind: "estimate" },
            totalGroup: { amount: 0, currency: "INR", kind: "estimate" },
            emergencyReserve: { amount: 0, currency: "INR", kind: "estimate" },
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

function request(): Request {
  return new Request("http://localhost/api/plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      request: {
        from: "Vadodara",
        to: "Kolkata",
        days: 5,
        people: 2,
        pace: "Packed",
        interests: ["Food", "History"],
        health: { ageGroups: ["20–30"] },
      },
      destination: { name: "Kolkata", region: "West Bengal", country: "India" },
    }),
  });
}

function starvedGoogleResponse(count: number) {
  return jsonResponse({
    places: Array.from({ length: count }, (_, index) => ({
      id: `k${index + 1}`,
      displayName: { text: `Kolkata Landmark ${index + 1}`, languageCode: "en" },
      rating: 4.5,
      userRatingCount: 50000 - index * 1000,
      formattedAddress: `Landmark ${index + 1}, Kolkata`,
      types: ["tourist_attraction", "point_of_interest"],
      primaryType: "tourist_attraction",
      businessStatus: "OPERATIONAL",
      location: { latitude: 22.5 + index * 0.001, longitude: 88.3 + index * 0.001 },
    })),
  });
}

describe("/api/plan with a pool smaller than the trip needs", () => {
  beforeEach(() => {
    vi.stubEnv("GOOGLE_PLACES_API_KEY", "test-key");
    vi.stubEnv("GEMINI_API_KEY", "test-gemini");
    vi.stubEnv("TAVILY_API_KEY", "test-tavily");
    vi.stubEnv("MOCK_AI", "false");
    vi.stubEnv("PLACES_MIN_REVIEWS", "0");
    vi.stubEnv("PLACES_MIN_RATING", "0");
    vi.stubEnv("PLACES_ENABLED", "true");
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

  it("gives every day at least one sightseeing stop when the pool is short", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () => starvedGoogleResponse(8)),
    );

    const response = await POST(request());
    expect(response.status).toBe(200);
    const body = await response.json();

    const perDay = body.plan.days.map(
      (day: { day: number; items: { type: string; place: string }[] }) => ({
        day: day.day,
        attractions: day.items.filter((item) => item.type === "attraction").length,
        food: day.items.filter((item) => item.type === "food").length,
        names: day.items.filter((item) => item.type === "attraction").map((item) => item.place),
      }),
    );
    console.log(JSON.stringify(perDay, null, 2));

    for (const day of perDay) {
      expect(day.attractions).toBeGreaterThanOrEqual(1);
    }
    const names = perDay.flatMap((day: { names: string[] }) => day.names);
    expect(new Set(names).size).toBe(names.length);
  });
});
