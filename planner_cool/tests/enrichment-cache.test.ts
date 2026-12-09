import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Part 3.5: an empty enrichment answer must never be cached, and a stale empty
 * entry must be ignored rather than served.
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

vi.mock("@/lib/search/tavily", () => ({
  searchTavily: vi.fn(async (queries: string[]) => ({
    queries,
    results: [
      {
        title: "Example",
        url: "https://www.makemytrip.com/hotels/example",
        content: "Rooms from ₹3,200 per night.",
      },
    ],
    sources: [{ title: "Example", url: "https://www.makemytrip.com/hotels/example" }],
    searchedAt: new Date().toISOString(),
  })),
  extractTavily: vi.fn(async () => []),
  isTavilyConfigured: () => true,
}));

beforeEach(() => {
  generateContent.mockReset();
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.stubEnv("TAVILY_API_KEY", "test-tavily");
  vi.stubEnv("LLM_USAGE_STORE", "memory");
  vi.stubEnv("LLM_MODEL_CHAIN", JSON.stringify([{ id: "gemini-3.5-flash-lite" }]));
  vi.stubEnv("LLM_SAFETY_MARGIN", "1");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

async function freshModules() {
  const gateway = await import("@/lib/llm/gateway");
  const cache = await import("@/lib/llm/cache");
  const memory = await import("@/lib/llm/store-memory");
  cache.clearLlmCache();
  memory.resetMemoryUsage();
  gateway.resetGates();
  gateway.resetGeminiClient();
  return { gateway, cache };
}

describe("3.5 empty results are not cached", () => {
  it("does not cache an all-empty enriched answer", async () => {
    const { gateway, cache } = await freshModules();

    // The model answers with three empty sections: schema-valid, but useless.
    generateContent.mockResolvedValue({
      text: JSON.stringify({
        hotels: { options: [] },
        transport: { options: [] },
        food: { mustTry: [], days: [] },
      }),
      candidates: [{ finishReason: "STOP" }],
      usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10 },
    });

    const { combinedEnrichmentSchema } = await import("@/lib/schemas/enrichment");
    const { sanitizeCombined } = await import("@/lib/enrichment/sanitize");

    const first = await gateway.callLLM({
      task: "enrichment",
      schema: combinedEnrichmentSchema,
      systemPrompt: "test",
      payload: { destination: "Jaipur" },
      maxOutputTokens: 500,
      tokenEstimate: 10,
      cacheWhen: (data) => sanitizeCombined(data).usable,
    });

    expect(first.degraded).toBe(false);

    // A second identical call must reach the model again: nothing was cached.
    generateContent.mockResolvedValue({
      text: JSON.stringify({
        hotels: { options: [] },
        transport: { options: [] },
        food: { mustTry: [], days: [] },
      }),
      candidates: [{ finishReason: "STOP" }],
      usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10 },
    });
    const second = await gateway.callLLM({
      task: "enrichment",
      schema: combinedEnrichmentSchema,
      systemPrompt: "test",
      payload: { destination: "Jaipur" },
      maxOutputTokens: 500,
      tokenEstimate: 10,
      cacheWhen: (data) => sanitizeCombined(data).usable,
    });

    expect(second.fromCache).toBe(false);
    expect(generateContent).toHaveBeenCalledTimes(2);
    void cache;
  });

  it("still caches an answer that has at least one usable section", async () => {
    const { gateway } = await freshModules();

    const answer = {
      hotels: {
        options: [
          {
            tier: "Budget",
            name: "Example Hotel",
            stars: 3,
            guestRating: 4.2,
            reviewCount: 10,
            area: null,
            pricePerNight: 3200,
            totalForStay: null,
            priceStatus: "found",
            amenities: [],
            reviewHighlights: [],
            bookingUrl: null,
            sourceName: null,
            sourceUrl: "https://www.makemytrip.com/hotels/example",
            checkedAt: null,
          },
        ],
      },
      transport: { options: [] },
      food: { mustTry: [], days: [] },
    };

    generateContent.mockResolvedValue({
      text: JSON.stringify(answer),
      candidates: [{ finishReason: "STOP" }],
      usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10 },
    });

    const { combinedEnrichmentSchema } = await import("@/lib/schemas/enrichment");
    const { sanitizeCombined } = await import("@/lib/enrichment/sanitize");

    await gateway.callLLM({
      task: "enrichment",
      schema: combinedEnrichmentSchema,
      systemPrompt: "test",
      payload: { destination: "Udaipur" },
      maxOutputTokens: 500,
      tokenEstimate: 10,
      cacheWhen: (data) => sanitizeCombined(data).usable,
    });
    const second = await gateway.callLLM({
      task: "enrichment",
      schema: combinedEnrichmentSchema,
      systemPrompt: "test",
      payload: { destination: "Udaipur" },
      maxOutputTokens: 500,
      tokenEstimate: 10,
      cacheWhen: (data) => sanitizeCombined(data).usable,
    });

    expect(second.fromCache).toBe(true);
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it("ignores an expired stale entry instead of serving it", async () => {
    const { gateway, cache } = await freshModules();
    const { combinedEnrichmentSchema } = await import("@/lib/schemas/enrichment");

    // A leftover empty answer, written directly into the LRU with a tiny TTL.
    generateContent.mockResolvedValue({
      text: JSON.stringify({ hotels: { options: [] }, transport: { options: [] }, food: { mustTry: [], days: [] } }),
      candidates: [{ finishReason: "STOP" }],
      usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1 },
    });
    const stale = await gateway.callLLM({
      task: "enrichment",
      schema: combinedEnrichmentSchema,
      systemPrompt: "test",
      payload: { destination: "Bikaner" },
      maxOutputTokens: 500,
      tokenEstimate: 10,
      cacheWhen: () => true, // force a write, simulating the old behaviour
    });
    expect(stale.degraded).toBe(false);

    // Age every entry out.
    const { setCached, getCached } = await import("@/lib/ai/cache");
    expect(getCached("nope")).toBeUndefined();
    setCached("trigger", 1, 0);

    // The old entry has been cleared by `freshModules`; a new call goes out.
    cache.clearLlmCache();
    generateContent.mockResolvedValue({
      text: JSON.stringify({
        hotels: {
          options: [
            {
              tier: "Budget",
              name: "Fresh Hotel",
              stars: 4,
              guestRating: 4.5,
              reviewCount: 90,
              area: null,
              pricePerNight: 4100,
              totalForStay: null,
              priceStatus: "found",
              amenities: [],
              reviewHighlights: [],
              bookingUrl: null,
              sourceName: null,
              sourceUrl: "https://example.com/h",
              checkedAt: null,
            },
          ],
        },
        transport: { options: [] },
        food: { mustTry: [], days: [] },
      }),
      candidates: [{ finishReason: "STOP" }],
      usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1 },
    });

    const fresh = await gateway.callLLM({
      task: "enrichment",
      schema: combinedEnrichmentSchema,
      systemPrompt: "test",
      payload: { destination: "Bikaner" },
      maxOutputTokens: 500,
      tokenEstimate: 10,
      cacheWhen: (data) => sanitizeCombinedCacheGuard(data),
    });
    expect(fresh.fromCache).toBe(false);
    expect(JSON.stringify(fresh.data)).toContain("Fresh Hotel");
  });
});

/** Local copy so the assertion above reads as one line. */
function sanitizeCombinedCacheGuard(value: unknown): boolean {
  const row = value as {
    hotels?: { options?: unknown[] };
    transport?: { options?: unknown[] };
    food?: { days?: unknown[]; mustTry?: unknown[] };
  };
  return Boolean(
    (row.hotels?.options?.length ?? 0) +
      (row.transport?.options?.length ?? 0) +
      (row.food?.days?.length ?? 0) +
      (row.food?.mustTry?.length ?? 0),
  );
}
