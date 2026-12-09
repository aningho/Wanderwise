import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
      const days = (input.payload.days ?? []) as {
        day: number;
        stops: { id: string; name: string; tag?: string }[];
      }[];
      return {
        data: {
          destination: { summary: "A city trip.", whyChosen: "You chose it." },
          interestNotes: [],
          days: days.map((day) => ({
            day: day.day,
            title: `Day ${day.day}`,
            summary: "A day.",
            stops: day.stops
              .filter((stop) => !stop.tag)
              .map((stop) => ({
                placeId: stop.id,
                description: `A real description of ${stop.name}.`,
                tip: "Real stop.",
              })),
            mealSuggestions: ["Local", "Local", "Local", "Local"],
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
