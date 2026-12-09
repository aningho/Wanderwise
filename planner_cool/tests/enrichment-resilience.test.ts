import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Part 3.1-3.6: enrichment is one call, never all-or-nothing, never cached
 * empty, and always falls back deterministically. Tavily and Gemini are mocked.
 */

const callLLM = vi.fn();
const searchTavily = vi.fn();

vi.mock("@/lib/llm/gateway", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/llm/gateway")>();
  return { ...actual, callLLM: (...args: unknown[]) => callLLM(...args) };
});

vi.mock("@/lib/search/tavily", () => ({
  searchTavily: (...args: unknown[]) => searchTavily(...args),
  extractTavily: vi.fn(async () => []),
  isTavilyConfigured: () => true,
}));

const HOTEL_SOURCE = "https://www.makemytrip.com/hotels/example-hotel";
const TRAIN_SOURCE = "https://www.ixigo.com/trains/12985";

function researchFor(url: string, title: string, content: string) {
  return {
    queries: [],
    results: [{ title, url, content }],
    sources: [{ title, url }],
    searchedAt: new Date().toISOString(),
  };
}

function hotel(overrides: Record<string, unknown> = {}) {
  return {
    tier: "Budget",
    name: "Example Hotel",
    stars: 3,
    guestRating: 4.1,
    reviewCount: 100,
    area: "Old city",
    pricePerNight: 3200,
    totalForStay: null,
    priceStatus: "found",
    amenities: ["Restaurant"],
    reviewHighlights: ["Good location"],
    bookingUrl: null,
    sourceName: "makemytrip.com",
    sourceUrl: HOTEL_SOURCE,
    checkedAt: null,
    ...overrides,
  };
}

function transport(overrides: Record<string, unknown> = {}) {
  return {
    direction: "outbound",
    mode: "Train",
    name: "Jaipur Express",
    number: "12985",
    operator: null,
    busType: null,
    airline: null,
    departure: "06:00",
    arrival: "11:30",
    duration: "5h 30m",
    runsOn: null,
    fare: 850,
    fares: [{ travelClass: "3A", price: 850 }],
    bookingUrl: null,
    sourceName: "ixigo.com",
    sourceUrl: TRAIN_SOURCE,
    checkedAt: null,
    ...overrides,
  };
}

function foodDay(day: number) {
  return { day, breakfast: null, lunch: null, dinner: null, snacks: null };
}

function okAnswer(overrides: Record<string, unknown> = {}) {
  return {
    data: {
      hotels: { options: [hotel()] },
      transport: { options: [transport()] },
      food: { mustTry: ["Dal baati"], days: [foodDay(1), foodDay(2)] },
      ...overrides,
    },
    modelUsed: "gemini-3.5-flash-lite",
    fromCache: false,
    degraded: false,
    degradedReason: null,
    usage: { inputTokens: 100, outputTokens: 200 },
  };
}

const request = {
  destination: "Jaipur",
  from: "Mumbai",
  days: 2,
  people: 2,
  budget: 20000,
  budgetMode: "total" as const,
  travelType: "Round Trip" as const,
  travelModes: ["Train"],
  pace: "Balanced",
  foodNames: ["Rawat Mishthan Bhandar"],
};

beforeEach(() => {
  callLLM.mockReset();
  searchTavily.mockReset();
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.stubEnv("TAVILY_API_KEY", "test-tavily");
  vi.stubEnv("LLM_USAGE_STORE", "memory");
  vi.stubEnv("LLM_MAX_CALLS_PER_ENRICHMENT", "1");

  searchTavily.mockImplementation(async (queries: string[]) => {
    const query = queries.join(" ");
    if (/hotel/i.test(query)) {
      return researchFor(HOTEL_SOURCE, "Example Hotel details", "Rooms from ₹3,200 per night. 3 star hotel.");
    }
    if (/train|bus|flight/i.test(query)) {
      return researchFor(TRAIN_SOURCE, "Mumbai to Jaipur trains", "12985 express fare ₹850 sleeper.");
    }
    return researchFor("https://example.com/food", "Jaipur food", "Dal baati is a local dish.");
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

async function run() {
  const { runCombinedEnrichment } = await import("@/lib/ai/enrichment");
  return runCombinedEnrichment(request);
}

describe("3.1 happy path", () => {
  it("makes exactly one Gemini call and marks all three sections ready", async () => {
    callLLM.mockResolvedValue(okAnswer());
    const result = await run();

    expect(callLLM).toHaveBeenCalledTimes(1);
    expect(callLLM.mock.calls[0][0].task).toBe("enrichment");
    expect(result.data.hotels.status).toBe("ready");
    expect(result.data.transport.status).toBe("ready");
    expect(result.data.food.status).toBe("ready");
    expect(result.telemetry.geminiCalls).toBe(1);
    expect(result.fallback).toBe(false);
  });

  it("passes a found hotel price through unchanged", async () => {
    callLLM.mockResolvedValue(okAnswer());
    const result = await run();
    expect(result.data.hotels.items[0].pricePerNight).toBe(3200);
    expect(result.data.hotels.items[0].priceStatus).toBe("found");
  });
});

describe("3.2 one invalid section", () => {
  it("keeps the other two sections and marks the broken one partial/na", async () => {
    callLLM.mockResolvedValue(
      okAnswer({
        hotels: {
          options: [
            // A price that claims "found" with no source must become "na".
            hotel({ pricePerNight: 4500, sourceUrl: null, priceStatus: "found" }),
            // A completely broken item is dropped, not fatal.
            { tier: "Comfort", name: null },
          ],
        },
      }),
    );

    const result = await run();

    // Still one call: a bad item never triggers a retry.
    expect(callLLM).toHaveBeenCalledTimes(1);
    expect(result.data.transport.status).toBe("ready");
    expect(result.data.food.status).toBe("ready");
    // One usable hotel survives, one broken item is dropped.
    expect(result.data.hotels.status).toBe("partial");
    expect(result.data.hotels.items).toHaveLength(1);
    // Honesty: no source means no "found" price.
    expect(result.data.hotels.items[0].priceStatus).toBe("na");
    expect(result.data.hotels.items[0].pricePerNight).toBeNull();
  });
});

describe("3.3 truncated JSON", () => {
  it("salvages a cut-off answer with no extra call", async () => {
    // The gateway returns the salvage; from the engine's side it is simply a
    // valid partial answer, and no second call happens.
    callLLM.mockImplementation(async () => ({
      ...okAnswer({ food: { mustTry: ["Dal baati"], days: [foodDay(1)] } }),
    }));
    const result = await run();
    expect(callLLM).toHaveBeenCalledTimes(1);
    expect(result.data.food.items).toHaveLength(1);
    expect(result.data.hotels.status).toBe("ready");
  });
});

describe("3.4 degraded / over budget", () => {
  it("returns the deterministic fallback with 0 Gemini calls", async () => {
    callLLM.mockResolvedValue({
      data: null,
      modelUsed: null,
      fromCache: false,
      degraded: true,
      degradedReason: "budget",
      usage: { inputTokens: 0, outputTokens: 0 },
    });

    const result = await run();

    expect(callLLM).toHaveBeenCalledTimes(1);
    expect(result.data.usable).toBe(true);
    expect(result.fallback).toBe(true);
    expect(result.degraded).toBe(true);
    // Transport always has a labelled estimate; hotels have a real found price
    // from Tavily, and food reuses the name the plan already held.
    expect(result.data.transport.status).toBe("degraded");
    expect(result.data.transport.items.length).toBeGreaterThan(0);
    expect(result.data.food.items.length).toBeGreaterThan(0);
    expect(result.data.food.items[0].lunch?.name).toBe("Rawat Mishthan Bhandar");
  });

  it("never returns an empty object even when Tavily fails too", async () => {
    searchTavily.mockResolvedValue({
      queries: [],
      results: [],
      sources: [],
      searchedAt: new Date().toISOString(),
    });
    callLLM.mockResolvedValue(okAnswer());

    const result = await run();

    // No research means no model call at all.
    expect(callLLM).not.toHaveBeenCalled();
    // Transport estimates still exist, so the section is never blank.
    expect(result.data.transport.items.length).toBeGreaterThan(0);
    expect(result.data.hotels.items.length).toBe(0);
    expect(result.data.hotels.status).toBe("failed");
  });
});

describe("3.6 own budget", () => {
  it("still calls the model after plan generation spent its budget", async () => {
    const { createBudget } = await import("@/lib/llm/budget");
    const planBudget = createBudget("plan", 1);
    planBudget.used = 1; // fully spent by the plan

    callLLM.mockResolvedValue(okAnswer());
    const { runCombinedEnrichment } = await import("@/lib/ai/enrichment");
    const result = await runCombinedEnrichment(request);

    expect(callLLM).toHaveBeenCalledTimes(1);
    expect(result.data.usable).toBe(true);
    // The enrichment budget the engine passed is fresh, not the plan's.
    const passedBudget = callLLM.mock.calls[0][0].budget;
    expect(passedBudget.max).toBe(1);
    expect(passedBudget.used).toBe(0);
    expect(passedBudget).not.toBe(planBudget);
  });
});
