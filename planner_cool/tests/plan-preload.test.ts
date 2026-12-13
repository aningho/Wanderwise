import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PlacePoolItem } from "@/lib/places/types";
import { tripPlanSchema } from "@/lib/schemas/plan";

/**
 * Preloaded enrichment pipeline: the combined Gemini call must start while the
 * optimizer is still working, the itinerary call must not wait for enrichment,
 * and the total Gemini use for a new plan must stay at 2 on the happy path.
 */

const callLLM = vi.fn();
const searchTavily = vi.fn();
const extractTavily = vi.fn(async () => []);
const routingState: {
  mode: "fast" | "gate";
  release: (() => void) | null;
  timedOut: boolean;
} = { mode: "fast", release: null, timedOut: false };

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

vi.mock("@/lib/ai/research", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ai/research")>();
  return {
    ...actual,
    researchForPlan: vi.fn(async () => ({
      queries: ["Jaipur travel"],
      results: [
        {
          title: "Jaipur guide",
          url: "https://example.com/guide",
          content: "A general guide to Jaipur.",
        },
      ],
      sources: [{ title: "Jaipur guide", url: "https://example.com/guide" }],
      searchedAt: new Date().toISOString(),
      cached: false,
    })),
  };
});

vi.mock("@/lib/search/tavily", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/search/tavily")>();
  return {
    ...actual,
    searchTavily: (queries: unknown, options?: unknown) => searchTavily(queries, options),
    extractTavily: () => extractTavily(),
    isTavilyConfigured: () => true,
  };
});

vi.mock("@/lib/routing/day-routing", async () => {
  return {
    applyDayRouting: vi.fn(async (input: { planned: unknown }) => {
      if (routingState.mode === "gate") {
        await new Promise<void>((resolve) => {
          routingState.release = resolve;
          setTimeout(() => {
            routingState.timedOut = true;
            resolve();
          }, 80);
        });
      }
      return {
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
      };
    }),
  };
});

function jsonResponse(payload: unknown, status = 200): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => payload } as Response;
}

function googleResponse(count = 12) {
  return jsonResponse({
    places: Array.from({ length: count }, (_, index) => ({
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

function itineraryAnswer(payload: Record<string, unknown>) {
  const days = (payload.days ?? []) as {
    day: number;
    stops: { id: string; name: string; tag?: string }[];
  }[];
  return {
    data: {
      destination: { summary: "A pink city trip.", whyChosen: "You chose it." },
      interestNotes: [],
      days: days.map((day) => ({
        day: day.day,
        title: `Day ${day.day}`,
        summary: "A calm day.",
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

function enrichmentAnswer() {
  return {
    data: {
      hotels: {
        options: [
          {
            tier: "Budget",
            name: "Hotel One",
            stars: 3,
            guestRating: 4.2,
            reviewCount: 120,
            area: "Old city",
            pricePerNight: 1200,
            totalForStay: null,
            priceStatus: "found",
            amenities: [],
            reviewHighlights: [],
            bookingUrl: null,
            sourceName: "example.com",
            sourceUrl: "https://example.com/hotel-one",
            checkedAt: null,
          },
          {
            tier: "Comfort",
            name: "Hotel Two",
            stars: 5,
            guestRating: 4.8,
            reviewCount: 900,
            area: "New city",
            pricePerNight: 9000,
            totalForStay: null,
            priceStatus: "found",
            amenities: [],
            reviewHighlights: [],
            bookingUrl: null,
            sourceName: "example.com",
            sourceUrl: "https://example.com/hotel-two",
            checkedAt: null,
          },
        ],
      },
      transport: {
        options: [
          {
            direction: "outbound",
            mode: "Train",
            name: "Jaipur Express",
            fare: 800,
            sourceName: "example.com",
            sourceUrl: "https://example.com/train-one",
          },
          {
            direction: "outbound",
            mode: "Flight",
            name: "Jaipur Air",
            fare: 6000,
            sourceName: "example.com",
            sourceUrl: "https://example.com/flight-one",
          },
        ],
      },
      food: {
        mustTry: ["Dal baati"],
        days: [
          {
            day: 1,
            breakfast: {
              name: "Cafe One",
              type: "cafe",
              typicalPrice: 200,
              priceStatus: "found",
              sourceUrl: "https://example.com/cafe-one",
            },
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

function degraded() {
  return {
    data: null,
    modelUsed: null,
    fromCache: false,
    degraded: true,
    degradedReason: "no_capacity",
    usage: { inputTokens: 0, outputTokens: 0 },
  };
}

function planRequest(budget = 20000) {
  return {
    tripRequest: {
      to: "Jaipur",
      from: "Mumbai",
      days: 3,
      people: 2,
      budget,
      budgetMode: "total" as const,
      budgetStyle: "Balanced" as const,
      travelType: "Round Trip" as const,
      travelModes: ["Train" as const],
      pace: "Balanced" as const,
      foodPreference: "Veg" as const,
    },
    destination: { name: "Jaipur", region: "Rajasthan", country: "India" },
  };
}

async function runPipeline(options: {
  budget?: number;
  signal?: AbortSignal;
  events?: unknown[];
  reusePlacePool?: PlacePoolItem[];
}) {
  const { generatePlan } = await import("@/lib/plan/generate");
  const events = options.events ?? [];
  return generatePlan({
    ...planRequest(options.budget),
    ...(options.reusePlacePool ? { reusePlacePool: options.reusePlacePool } : {}),
    signal: options.signal,
    emit: (event) => events.push(event),
  });
}

beforeEach(() => {
  callLLM.mockReset();
  searchTavily.mockReset();
  extractTavily.mockReset();
  extractTavily.mockResolvedValue([]);
  routingState.mode = "fast";
  routingState.release = null;
  routingState.timedOut = false;

  callLLM.mockImplementation(async (input: {
    task: string;
    payload: Record<string, unknown>;
    budget?: { used: number; max: number };
  }) => {
    // The real gateway spends the caller's budget; mirror that so the meta line
    // reflects the two calls the same way production does.
    if (input.budget) input.budget.used += 1;
    if (input.task === "itinerary" || input.task === "itinerary-repair") {
      return itineraryAnswer(input.payload);
    }
    if (input.task === "enrichment") {
      if (routingState.mode === "gate" && routingState.release) routingState.release();
      return enrichmentAnswer();
    }
    return degraded();
  });

  searchTavily.mockImplementation(async (queries: string[]) => {
    const query = queries.join(" ");
    return {
      queries,
      results: [
        {
          title: `Research for ${query.slice(0, 30)}`,
          url: `https://example.com/search/${encodeURIComponent(query.slice(0, 20))}`,
          content:
            "Hotel rooms from ₹1200 per night. Jaipur Express train fare ₹800. Cafe One serves local food for ₹200 per person.",
        },
      ],
      sources: [
        {
          title: `Research for ${query.slice(0, 30)}`,
          url: `https://example.com/search/${encodeURIComponent(query.slice(0, 20))}`,
        },
      ],
      searchedAt: new Date().toISOString(),
      cached: false,
    };
  });

  vi.stubEnv("GOOGLE_PLACES_API_KEY", "test-places");
  vi.stubEnv("GEMINI_API_KEY", "test-gemini");
  vi.stubEnv("TAVILY_API_KEY", "test-tavily");
  vi.stubEnv("MOCK_AI", "false");
  vi.stubEnv("PLACES_MIN_REVIEWS", "0");
  vi.stubEnv("PLACES_MIN_RATING", "0");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      String(url).includes("places.googleapis.com")
        ? googleResponse()
        : jsonResponse({ code: "Ok", durations: [[0]] }),
    ),
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("preloaded enrichment pipeline", () => {
  it("uses exactly one enrichment and one itinerary Gemini call", async () => {
    const events: { type: string }[] = [];
    const { plan, meta } = await runPipeline({ events });

    const tasks = callLLM.mock.calls.map(([input]) => input.task);
    expect(tasks.filter((task) => task === "enrichment")).toHaveLength(1);
    expect(tasks.filter((task) => task === "itinerary")).toHaveLength(1);
    expect(meta.calls.gemini).toBe(2);

    // No category is searched twice: every Tavily query is unique.
    const queries = searchTavily.mock.calls.map(([value]) => JSON.stringify(value));
    expect(new Set(queries).size).toBe(queries.length);

    // The enrichment call has its own budget of exactly one; the itinerary
    // budget can also afford one repair.
    const enrichmentCall = callLLM.mock.calls.find(([input]) => input.task === "enrichment")![0];
    const itineraryCall = callLLM.mock.calls.find(([input]) => input.task === "itinerary")![0];
    expect(enrichmentCall.budget.max).toBe(1);
    expect(itineraryCall.budget.max).toBeGreaterThanOrEqual(1);

    // All three sections are ready before `done`.
    const types = events.map((event) => event.type);
    const doneAt = types.lastIndexOf("done");
    for (const section of ["enrichment:stay", "enrichment:transport", "enrichment:food"]) {
      expect(types.indexOf(section)).toBeGreaterThan(-1);
      expect(types.indexOf(section)).toBeLessThan(doneAt);
      expect(plan.enrichment).toBeDefined();
    }
    expect(plan.enrichment?.hotels).toHaveLength(2);
    expect(plan.enrichment?.transport).toHaveLength(2);
    expect(plan.enrichment?.food?.mustTry).toEqual(["Dal baati"]);

    // The same payload can be saved and reopened without another request.
    const reopened = tripPlanSchema.parse(plan);
    expect(reopened.enrichment?.hotels).toHaveLength(2);
    expect(reopened.budget.lines.length).toBe(5);
  });

  it("starts enrichment before the optimizer finishes", async () => {
    routingState.mode = "gate";
    const events: { type: string }[] = [];
    await runPipeline({ events });

    // If the pipeline awaited routing first, the gate would only be released by
    // its own 80ms timeout and this flag would be true.
    expect(routingState.timedOut).toBe(false);
    const types = events.map((event) => event.type);
    const enrichmentAt = types.indexOf("enrichment:stay");
    const itineraryAt = types.indexOf("itinerary");
    expect(enrichmentAt).toBeGreaterThan(-1);
    expect(itineraryAt).toBeGreaterThan(-1);
  });

  it("keeps the itinerary when enrichment fails and still fills every section", async () => {
    callLLM.mockImplementation(async (input: { task: string; payload: Record<string, unknown> }) => {
      if (input.task === "enrichment") return degraded();
      return itineraryAnswer(input.payload);
    });

    const events: { type: string }[] = [];
    const { plan, meta } = await runPipeline({ events });

    expect(plan.degraded).toBe(false);
    expect(plan.days.length).toBe(3);
    expect(meta.sections.transport.status).toBe("degraded");
    expect(plan.enrichment?.transport?.length).toBeGreaterThan(0);
    // Every budget line is a real number or honestly unknown, never a fake ₹0.
    for (const line of plan.budget.lines) {
      expect(line.groupTotal.amount > 0 || line.priceStatus === "na").toBe(true);
    }
  });

  it("keeps enrichment when the itinerary fails and uses the template writer", async () => {
    callLLM.mockImplementation(async (input: { task: string }) => {
      if (input.task === "itinerary") return degraded();
      return enrichmentAnswer();
    });

    const events: { type: string }[] = [];
    const { plan } = await runPipeline({ events });

    expect(plan.degraded).toBe(true);
    expect(plan.enrichment?.hotels?.length).toBeGreaterThan(0);
    for (const day of plan.days) {
      expect(day.items.length).toBeGreaterThan(0);
      for (const item of day.items) {
        expect(item.startTime).toMatch(/^\d{2}:\d{2}$/);
      }
    }
  });

  it("emits a progressive budget and picks cheaper options without another call", async () => {
    const events: { type: string; budget?: { calculating: boolean; breakdown: { type: string }[]; overBy: number | null } }[] = [];
    const { plan, meta } = await runPipeline({ budget: 4000, events });

    const budgetEvents = events.filter((event) => event.type === "budget");
    expect(budgetEvents.length).toBeGreaterThanOrEqual(3);
    // First event: every category is pending, none is ₹0.
    expect(budgetEvents[0].budget?.calculating).toBe(true);
    expect(budgetEvents[0].budget?.breakdown.every((line) => line.type === "na")).toBe(true);

    // Final event: nothing is pending.
    const final = budgetEvents[budgetEvents.length - 1].budget;
    expect(final?.calculating).toBe(false);

    // The over-budget case selects the cheaper already-fetched hotel/transport.
    expect(plan.enrichment?.selection?.hotelIndex).toBe(0);
    expect(plan.enrichment?.selection?.outboundIndex).toBe(0);
    expect(meta.calls.gemini).toBe(2);
    expect(callLLM).toHaveBeenCalledTimes(2);
  });

  it("reusing a saved pool makes no Tavily and no enrichment call", async () => {
    const pool = Array.from({ length: 6 }, (_, index) => ({
      placeId: `reuse-${index + 1}`,
      name: `Saved Landmark ${index + 1}`,
      rank: index + 1,
      reviewsCount: 1000,
      rating: 4.5,
      address: "Jaipur",
      source: "google_places" as const,
      generic: false,
      types: [],
      primaryType: null,
    }));

    const { plan } = await runPipeline({ reusePlacePool: pool });

    expect(searchTavily).not.toHaveBeenCalled();
    const tasks = callLLM.mock.calls.map(([input]) => input.task);
    expect(tasks).toContain("itinerary");
    expect(tasks).not.toContain("enrichment");
    expect(plan.enrichment).toBeUndefined();
    expect(plan.placesRequestsUsed).toBe(0);
  });

  it("does not start new Gemini calls when the client is already gone", async () => {
    const controller = new AbortController();
    controller.abort();
    const events: { type: string }[] = [];
    const { plan } = await runPipeline({ events, signal: controller.signal });

    expect(callLLM).not.toHaveBeenCalled();
    // A complete (template) plan is still returned rather than throwing, and
    // even a no-Places day keeps its meal slots visible.
    expect(plan.days.length).toBe(3);
    for (const day of plan.days) {
      expect(day.items.length).toBeGreaterThan(0);
    }
  });
});
