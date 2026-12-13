import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The enrichment cache must be reusable across users planning the same trip:
 * a second identical request costs no Gemini quota and no network search. An
 * empty model answer must never enter the cache.
 */

const generateContent = vi.fn();

vi.mock("@google/genai", () => ({
  ApiError: class ApiError extends Error {
    status: number;
    constructor(message: string, status = 500) {
      super(message);
      this.status = status;
    }
  },
  ThinkingLevel: { MINIMAL: "MINIMAL", LOW: "LOW", MEDIUM: "MEDIUM", HIGH: "HIGH" },
  GoogleGenAI: class {
    models = { generateContent: (...args: unknown[]) => generateContent(...args) };
  },
}));

function tavilyResponse() {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      results: [
        {
          title: "Hotel One",
          url: "https://example.com/hotel-one",
          content: "Rooms from ₹1200 per night. 3 star hotel.",
        },
      ],
    }),
  } as Response;
}

function enrichmentJson() {
  return JSON.stringify({
    hotels: {
      options: [
        {
          tier: "Budget",
          name: "Hotel One",
          stars: 3,
          pricePerNight: 1200,
          totalForStay: null,
          priceStatus: "found",
          sourceName: "example.com",
          sourceUrl: "https://example.com/hotel-one",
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
          sourceUrl: "https://example.com/train-one",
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
          },
        },
      ],
    },
  });
}

const input = {
  destination: "Jaipur",
  from: "Mumbai",
  days: 3,
  people: 2,
  budget: 20000,
  budgetMode: "total" as const,
  travelType: "Round Trip" as const,
  travelModes: ["Train"],
  accommodation: ["Hotel"],
  foodPreference: "Veg",
  startDate: "2026-12-20",
  endDate: "2026-12-22",
  pace: "Balanced",
  budgetStyle: "Balanced",
  ageRule: "adults" as const,
  foodNames: ["Cafe One"],
  foodPlaces: [{ name: "Cafe One", area: "Old city", cuisine: "cafe" }],
};

async function run() {
  const { runCombinedEnrichment } = await import("@/lib/ai/enrichment");
  return runCombinedEnrichment(input);
}

beforeEach(async () => {
  generateContent.mockReset();
  generateContent.mockResolvedValue({
    text: enrichmentJson(),
    candidates: [{ finishReason: "STOP" }],
    usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 100 },
  });

  const { clearLlmCache } = await import("@/lib/llm/cache");
  const { resetMemoryUsage } = await import("@/lib/llm/store-memory");
  const { resetGates } = await import("@/lib/llm/gateway");
  const { clearCache } = await import("@/lib/ai/cache");
  clearLlmCache();
  clearCache();
  resetMemoryUsage();
  resetGates();

  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.stubEnv("TAVILY_API_KEY", "test-tavily");
  vi.stubEnv("MOCK_AI", "false");
  vi.stubEnv("LLM_USAGE_STORE", "memory");
  vi.stubEnv("LLM_MODEL_CHAIN", JSON.stringify([{ id: "gemini-3.5-flash-lite" }]));
  vi.stubEnv("LLM_SAFETY_MARGIN", "1");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      String(url).includes("api.tavily.com") ? tavilyResponse() : tavilyResponse(),
    ),
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("enrichment cache reuse", () => {
  it("serves a second identical trip with no Gemini or Tavily network call", async () => {
    const first = await run();
    const fetchMock = global.fetch as unknown as ReturnType<typeof vi.fn>;
    const tavilyCallsAfterFirst = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes("api.tavily.com"),
    ).length;
    expect(generateContent).toHaveBeenCalledTimes(1);
    expect(first.telemetry.cacheHit).toBe(false);

    const second = await run();
    const tavilyCallsAfterSecond = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes("api.tavily.com"),
    ).length;

    expect(generateContent).toHaveBeenCalledTimes(1);
    expect(tavilyCallsAfterSecond).toBe(tavilyCallsAfterFirst);
    expect(second.telemetry.cacheHit).toBe(true);
    expect(second.data.hotels.items).toHaveLength(1);
  });

  it("never caches an empty answer", async () => {
    generateContent.mockResolvedValue({
      text: JSON.stringify({
        hotels: { options: [] },
        transport: { options: [] },
        food: { mustTry: [], days: [] },
      }),
      candidates: [{ finishReason: "STOP" }],
      usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10 },
    });

    const first = await run();
    const second = await run();

    // The empty model answer was unusable, so it was never cached and the
    // gateway was asked again on the second identical request.
    expect(generateContent).toHaveBeenCalledTimes(2);
    expect(first.telemetry.cacheHit).toBe(false);
    expect(second.telemetry.cacheHit).toBe(false);
    // The deterministic fallback still populated what it could from research.
    expect(first.data.usable).toBe(true);
  });
});
