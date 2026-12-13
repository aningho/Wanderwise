import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FOOD_PLACES_FIELD_MASK } from "@/lib/places/google-client";

const callLLM = vi.fn();

vi.mock("@/lib/llm/gateway", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/llm/gateway")>();
  return {
    ...actual,
    callLLM: (input: unknown) => callLLM(input),
    gatewayCapacity: vi.fn(async () => ({
      degraded: false,
      soonestAt: null,
      available: ["gemini-3.5-flash-lite"],
    })),
  };
});

vi.mock("@/lib/routing/day-routing", async () => {
  return {
    applyDayRouting: vi.fn(async (input: { planned: unknown }) => ({
      days: input.planned,
      routing: null,
      optimised: [],
      placements: new Map(),
      matrix: null,
      dropped: [],
      unusedIds: [],
      coordById: new Map(),
      log: {
        n: 1,
        days: 1,
        source: "skip" as const,
        matrixMs: 0,
        optMs: 0,
        travelTotal: 0,
      },
    })),
  };
});

function jsonResponse(payload: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  } as Response;
}

function attractions(count = 12) {
  return jsonResponse({
    places: Array.from({ length: count }, (_, index) => ({
      id: `sg-attraction-${index + 1}`,
      displayName: { text: `Singapore Landmark ${index + 1}`, languageCode: "en" },
      rating: 4.5,
      userRatingCount: 20000 - index * 100,
      formattedAddress: `${index + 1} Marina Road, Singapore`,
      types: ["tourist_attraction", "point_of_interest"],
      primaryType: "tourist_attraction",
      businessStatus: "OPERATIONAL",
      location: { latitude: 1.28 + index * 0.001, longitude: 103.85 + index * 0.001 },
    })),
  });
}

function foodPlaces(count = 20) {
  return jsonResponse({
    places: Array.from({ length: count }, (_, index) => ({
      id: `sg-food-${index + 1}`,
      displayName: { text: `Singapore Kitchen ${index + 1}`, languageCode: "en" },
      rating: 4.3,
      userRatingCount: 1000 + index * 20,
      formattedAddress: `${index + 1} Food Street, Singapore`,
      types: ["restaurant", "cafe", "food"],
      primaryType: "restaurant",
      businessStatus: "OPERATIONAL",
      location: { latitude: 1.29 + index * 0.001, longitude: 103.86 + index * 0.001 },
      priceLevel: index % 2 === 0 ? "PRICE_LEVEL_INEXPENSIVE" : "PRICE_LEVEL_MODERATE",
      priceRange: {
        startPrice: { currencyCode: "SGD", units: String(8 + index), nanos: 0 },
        endPrice: { currencyCode: "SGD", units: String(15 + index), nanos: 0 },
      },
    })),
  });
}

function tavily(query: string[]) {
  return jsonResponse({
    results: [
      {
        title: "Singapore food guide",
        url: `https://example.com/food/${encodeURIComponent(query.join(" ").slice(0, 20))}`,
        content:
          "Lau Pa Sat is a hawker centre with satay from S$6 per dish. Maxwell Food Centre serves chicken rice at about S$5 per person. Komala Vilas has Indian vegetarian meals around S$12 per person.",
      },
    ],
  });
}

function itineraryAnswer(payload: Record<string, unknown>) {
  const days = (payload.days ?? []) as {
    day: number;
    stops: { id: string; name: string; tag?: string }[];
  }[];
  return {
    data: {
      destination: { summary: "A Singapore trip.", whyChosen: "You chose it." },
      interestNotes: [],
      days: days.map((day) => ({
        day: day.day,
        title: `Day ${day.day}`,
        summary: "A day in Singapore.",
        stops: day.stops
          .filter((stop) => !stop.tag)
          .map((stop) => ({
            placeId: stop.id,
            description: `A written description of ${stop.name}.`,
            tip: "A practical tip.",
          })),
        mealSuggestions: ["Breakfast", "Lunch", "Snacks", "Dinner"],
      })),
    },
    modelUsed: "gemini-3.5-flash-lite",
    fromCache: false,
    degraded: false,
    degradedReason: null,
    usage: { inputTokens: 100, outputTokens: 50 },
  };
}

function enrichmentAnswer() {
  return {
    data: {
      hotels: { options: [] },
      transport: { options: [] },
      food: {
        mustTry: ["Laksa", "Chicken rice"],
        candidates: [
          {
            name: "Lau Pa Sat",
            area: "Raffles Place",
            cuisine: "Hawker",
            priceLocal: 6,
            currency: "SGD",
            priceUnit: "per_person",
            sourceIndex: 0,
            signatureDishes: ["Satay"],
          },
          {
            name: "Maxwell Food Centre",
            area: "Chinatown",
            cuisine: "Hawker",
            priceLocal: 5,
            currency: "SGD",
            priceUnit: "per_person",
            sourceIndex: 0,
          },
          {
            name: "Komala Vilas",
            area: "Little India",
            cuisine: "Indian",
            priceLocal: 12,
            currency: "SGD",
            priceUnit: "per_person",
            sourceIndex: 0,
          },
        ],
      },
    },
    modelUsed: "gemini-3.5-flash-lite",
    fromCache: false,
    degraded: false,
    degradedReason: null,
    usage: { inputTokens: 100, outputTokens: 100 },
  };
}

function planRequest(): Request {
  return new Request("http://localhost/api/plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      request: {
        to: "Singapore",
        from: "Mumbai",
        days: 3,
        people: 2,
        budget: 120000,
        budgetMode: "total",
        budgetStyle: "Balanced",
        travelType: "Round Trip",
        travelModes: ["Flight"],
        foodPreference: "Veg",
        pace: "Balanced",
      },
      destination: { name: "Singapore", region: "Singapore", country: "Singapore" },
    }),
  });
}

beforeEach(() => {
  callLLM.mockReset();
  callLLM.mockImplementation(async (input: {
    task: string;
    payload: Record<string, unknown>;
    budget?: { used: number; max: number };
  }) => {
    if (input.budget) input.budget.used += 1;
    if (input.task === "itinerary") return itineraryAnswer(input.payload);
    if (input.task === "enrichment") return enrichmentAnswer();
    return {
      data: { places: [] },
      modelUsed: null,
      fromCache: false,
      degraded: true,
      degradedReason: "unused",
      usage: { inputTokens: 0, outputTokens: 0 },
    };
  });

  vi.stubEnv("GOOGLE_PLACES_API_KEY", "test-places");
  vi.stubEnv("GEMINI_API_KEY", "test-gemini");
  vi.stubEnv("TAVILY_API_KEY", "test-tavily");
  vi.stubEnv("MOCK_AI", "false");
  vi.stubEnv("PLACES_MIN_REVIEWS", "0");
  vi.stubEnv("PLACES_MIN_RATING", "0");
  vi.stubEnv("PLACES_FOOD_MODE", "foreign");
  vi.stubEnv("PLACES_FOOD_MAX_REQUESTS_PER_PLAN", "2");
  vi.stubEnv("PLACES_FOOD_MIN_RATING", "0");
  vi.stubEnv("PLACES_FOOD_MIN_REVIEWS", "0");
  vi.stubEnv("CURRENCY_CACHE_SECONDS", "0");

  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const href = String(url);
      if (href.includes("api.frankfurter.dev")) {
        return jsonResponse({ date: "2026-12-13", base: "SGD", quote: "INR", rate: 71.37 });
      }
      if (href.includes("places.googleapis.com")) {
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        const query = String(body.textQuery ?? "");
        if (/restaurant|cafe|bakery|food|vegetarian|halal/i.test(query)) {
          return foodPlaces();
        }
        return attractions();
      }
      return tavily(["Singapore food"]);
    }),
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("Singapore plan food", () => {
  it("produces 12 food stops with Google and Tavily places, 2 Gemini calls and 1 food Places request", async () => {
    const { POST } = await import("@/app/api/plan/route");
    const response = await POST(planRequest());
    expect(response.status).toBe(200);
    const body = await response.json();
    const plan = body.plan as {
      enrichment?: {
        food?: {
          days: {
            day: number;
            breakfast: {
              name: string;
              priceInr?: number | null;
              currency?: string | null;
            } | null;
            lunch: {
              name: string;
              priceInr?: number | null;
              currency?: string | null;
            } | null;
            dinner: {
              name: string;
              priceInr?: number | null;
              currency?: string | null;
            } | null;
            snacks: {
              name: string;
              priceInr?: number | null;
              currency?: string | null;
            } | null;
          }[];
        };
      };
      placesFoodRequests?: number;
    };

    const days = plan.enrichment?.food?.days ?? [];
    expect(days).toHaveLength(3);
    const places = days.flatMap((day) => [
      day.breakfast,
      day.lunch,
      day.snacks,
      day.dinner,
    ]);
    expect(places).toHaveLength(12);
    for (const day of days) {
      expect(day.breakfast).not.toBeNull();
      expect(day.lunch).not.toBeNull();
      expect(day.snacks).not.toBeNull();
      expect(day.dinner).not.toBeNull();
    }

    const names = places.map((place) => place?.name ?? "");
    expect(names.some((name) => name.startsWith("Singapore Kitchen"))).toBe(true);
    expect(
      names.some((name) =>
        ["Lau Pa Sat", "Maxwell Food Centre", "Komala Vilas"].includes(name),
      ),
    ).toBe(true);
    expect(places.some((place) => (place?.priceInr ?? 0) > 0)).toBe(true);
    expect(places.some((place) => place?.currency === "SGD")).toBe(true);

    const tasks = callLLM.mock.calls.map(([input]) => input.task);
    expect(tasks.filter((task) => task === "itinerary")).toHaveLength(1);
    expect(tasks.filter((task) => task === "enrichment")).toHaveLength(1);
    expect(body.meta.calls.gemini).toBe(2);
    expect(body.meta.calls.placesFood).toBe(1);
    expect(plan.placesFoodRequests).toBe(1);
    expect(body.meta.currency).toMatchObject({ code: "SGD", source: "live" });

    const fetchMock = global.fetch as unknown as ReturnType<typeof vi.fn>;
    const foodCalls = fetchMock.mock.calls.filter(([url, init]) => {
      if (!String(url).includes("places.googleapis.com")) return false;
      const headers = (init?.headers ?? {}) as Record<string, string>;
      return headers["X-Goog-FieldMask"] === FOOD_PLACES_FIELD_MASK;
    });
    expect(foodCalls).toHaveLength(1);
  });
});
