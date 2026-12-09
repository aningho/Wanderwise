import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Part 7.4, 7.6, 7.7, 7.8 and 7.10: fairness of the call budget across the
 * product. Each test counts the model calls one user action really makes.
 */

const callLLM = vi.fn();

vi.mock("@/lib/llm/gateway", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/llm/gateway")>();
  return {
    ...actual,
    callLLM: (...args: unknown[]) => callLLM(...args),
    gatewayCapacity: vi.fn(async () => ({
      degraded: false,
      soonestAt: null,
      available: ["gemini-3.5-flash-lite"],
    })),
  };
});

vi.mock("@/lib/ai/research", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ai/research")>();
  return {
    ...actual,
    researchForPlan: vi.fn(async () => ({
      queries: [],
      results: [],
      sources: [],
      searchedAt: new Date().toISOString(),
    })),
    researchForHotels: vi.fn(async () => emptyResearch()),
    researchForTransport: vi.fn(async () => emptyResearch()),
    researchForFood: vi.fn(async () => emptyResearch()),
  };
});

function emptyResearch() {
  return {
    queries: [],
    results: [
      {
        title: "A source",
        url: "https://example.com/a",
        content: "Some trimmed content about prices and places.",
      },
    ],
    sources: [{ title: "A source", url: "https://example.com/a" }],
    searchedAt: new Date().toISOString(),
  };
}

function itineraryAnswer(payload: Record<string, unknown>) {
  const days = (payload.days ?? []) as {
    day: number;
    stops: { id: string; name: string; tag?: string }[];
  }[];
  return {
    data: {
      destination: { summary: "A trip.", whyChosen: "You chose it." },
      interestNotes: [],
      days: days.map((day) => ({
        day: day.day,
        title: `Day ${day.day}`,
        summary: "A day.",
        stops: day.stops
          .filter((stop) => !stop.tag)
          .map((stop) => ({
            placeId: stop.id,
            description: `A written description of ${stop.name} for this trip.`,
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

function googlePlacesResponse(count = 12) {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      places: Array.from({ length: count }, (_, index) => ({
        id: `g${index + 1}`,
        displayName: { text: `Landmark ${index + 1}`, languageCode: "en" },
        rating: 4.5,
        userRatingCount: 20000 - index * 100,
        formattedAddress: `Landmark ${index + 1}`,
        types: ["tourist_attraction", "point_of_interest"],
        primaryType: "tourist_attraction",
        businessStatus: "OPERATIONAL",
        location: { latitude: 26.9 + index * 0.001, longitude: 75.8 + index * 0.001 },
      })),
    }),
  } as Response;
}

function osrmResponse() {
  return {
    ok: true,
    status: 200,
    json: async () => ({ code: "Ok", durations: [[0, 600], [600, 0]] }),
  } as Response;
}

function planRequest(reuse?: unknown): Request {
  return new Request("http://localhost/api/plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      request: { to: "Jaipur", days: 3, people: 2, pace: "Balanced" },
      destination: { name: "Jaipur", region: "Rajasthan", country: "India" },
      ...(reuse ? { reusePlan: reuse } : {}),
    }),
  });
}

beforeEach(() => {
  callLLM.mockReset();
  callLLM.mockImplementation(async (input: { payload: Record<string, unknown> }) =>
    itineraryAnswer(input.payload),
  );
  vi.stubEnv("GOOGLE_PLACES_API_KEY", "test-key");
  vi.stubEnv("GEMINI_API_KEY", "test-gemini");
  vi.stubEnv("TAVILY_API_KEY", "test-tavily");
  vi.stubEnv("MOCK_AI", "false");
  vi.stubEnv("PLACES_MIN_REVIEWS", "0");
  vi.stubEnv("PLACES_MIN_RATING", "0");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("a fresh plan", () => {
  it("makes at most one Gemini call on the happy path", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        String(url).includes("places.googleapis.com") ? googlePlacesResponse() : osrmResponse(),
      ),
    );

    const { POST } = await import("@/app/api/plan/route");
    const response = await POST(planRequest());
    expect(response.status).toBe(200);

    expect(callLLM).toHaveBeenCalledTimes(1);
    expect(callLLM.mock.calls[0][0].task).toBe("itinerary");
  });

  it("returns a valid, fully timed degraded plan when no model is available", async () => {
    callLLM.mockImplementation(async () => ({
      data: null,
      modelUsed: null,
      fromCache: false,
      degraded: true,
      degradedReason: "no_capacity",
      usage: { inputTokens: 0, outputTokens: 0 },
    }));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        String(url).includes("places.googleapis.com") ? googlePlacesResponse() : osrmResponse(),
      ),
    );

    const { POST } = await import("@/app/api/plan/route");
    const response = await POST(planRequest());
    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body.meta.degraded).toBe(true);
    expect(body.plan.degraded).toBe(true);
    expect(body.plan.days.length).toBe(3);

    // Every item still has a real time, and no day is empty.
    for (const day of body.plan.days) {
      expect(day.items.length).toBeGreaterThan(0);
      for (const item of day.items) {
        expect(item.startTime).toMatch(/^\d{2}:\d{2}$/);
        expect(item.endTime).toMatch(/^\d{2}:\d{2}$/);
      }
    }
  });
});

describe("edits", () => {
  it("regenerating from a saved pool still asks for text, but no new Places calls", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        String(url).includes("places.googleapis.com") ? googlePlacesResponse() : osrmResponse(),
      ),
    );

    const { POST } = await import("@/app/api/plan/route");
    const first = await POST(planRequest());
    const firstBody = await first.json();
    const callsAfterFirst = callLLM.mock.calls.length;

    const fetchMock = global.fetch as unknown as ReturnType<typeof vi.fn>;
    const placesCallsBefore = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes("places.googleapis.com"),
    ).length;

    const second = await POST(planRequest({ placePool: firstBody.plan.placePool }));
    expect(second.status).toBe(200);

    const placesCallsAfter = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes("places.googleapis.com"),
    ).length;

    expect(placesCallsAfter).toBe(placesCallsBefore);
    // Re-timing and reuse are free; one text call writes the words.
    expect(callLLM.mock.calls.length - callsAfterFirst).toBe(1);
  });
});

describe("enrichment", () => {
  it("fills hotels, transport and food with one Gemini call", async () => {
    // The three sections each search separately; stub the search client so the
    // merged research is non-empty and the one model call is reached.
    vi.doMock("@/lib/search/tavily", () => ({
      searchTavily: vi.fn(async (queries: string[]) => ({
        queries,
        results: [
          {
            title: "A source",
            url: "https://example.com/a",
            content: "Some trimmed content about prices and places.",
          },
        ],
        sources: [{ title: "A source", url: "https://example.com/a" }],
        searchedAt: new Date().toISOString(),
      })),
      extractTavily: vi.fn(async () => []),
      isTavilyConfigured: () => true,
    }));

    callLLM.mockImplementation(async () => ({
      data: { hotels: { options: [] }, transport: { options: [] }, food: { mustTry: [], days: [] } },
      modelUsed: "gemini-3.5-flash-lite",
      fromCache: false,
      degraded: false,
      degradedReason: null,
      usage: { inputTokens: 0, outputTokens: 0 },
    }));

    const { runCombinedEnrichment } = await import("@/lib/ai/enrichment");
    const result = await runCombinedEnrichment({
      destination: "Jaipur",
      days: 3,
      people: 2,
    });

    expect(result.data).not.toBeNull();
    expect(callLLM).toHaveBeenCalledTimes(1);
    expect(callLLM.mock.calls[0][0].task).toBe("enrichment");
  });
});
