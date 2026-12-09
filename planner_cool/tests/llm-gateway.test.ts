import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

/**
 * Part 7.1-7.5 and 7.9: the gateway's chain, quota and cache behaviour.
 *
 * Everything here runs on fake timers and a mocked SDK, so it is deterministic
 * and never touches a network or a real API key.
 */

const generateContent = vi.fn();

vi.mock("@google/genai", () => ({
  ApiError: class ApiError extends Error {
    status: number;
    details: unknown;
    constructor(message: string, status = 500, details?: unknown) {
      super(message);
      this.status = status;
      this.details = details;
    }
  },
  ThinkingLevel: { MINIMAL: "MINIMAL", LOW: "LOW", MEDIUM: "MEDIUM", HIGH: "HIGH" },
  GoogleGenAI: class {
    models = { generateContent: (...args: unknown[]) => generateContent(...args) };
  },
}));

const schema = z.object({ ok: z.boolean() });

function okResponse(value = { ok: true }) {
  return {
    text: JSON.stringify(value),
    candidates: [{ finishReason: "STOP" }],
    usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 },
  };
}

function rateLimitError(retryDelay?: string, message = "Resource has been exhausted (e.g. check quota).") {
  const details = retryDelay
    ? [{ "@type": "RetryInfo", retryDelay }]
    : [{ "@type": "QuotaFailure", violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel" }] }];
  return {
    status: 429,
    message,
    details,
    response: { status: 429, data: { error: { code: 429, message, details } } },
  };
}

async function importGateway() {
  const gateway = await import("@/lib/llm/gateway");
  const cache = await import("@/lib/llm/cache");
  const memory = await import("@/lib/llm/store-memory");
  cache.clearLlmCache();
  memory.resetMemoryUsage();
  gateway.resetGates();
  gateway.resetGeminiClient();
  return gateway;
}

async function call(overrides: Record<string, unknown> = {}) {
  const gateway = await importGateway();
  return gateway.callLLM({
    task: "itinerary",
    schema,
    systemPrompt: "test",
    payload: { days: 3, unique: Math.random() },
    maxOutputTokens: 1_000,
    tokenEstimate: 10,
    ...overrides,
  });
}

const TWO_MODELS = [
  { id: "gemini-3.5-flash-lite", rpm: 15, tpm: 250_000, rpd: 500 },
  { id: "gemini-3.6-flash", rpm: 5, tpm: 250_000, rpd: 20 },
];

beforeEach(() => {
  generateContent.mockReset();
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.stubEnv("LLM_USAGE_STORE", "memory");
  vi.stubEnv("LLM_MODEL_CHAIN", JSON.stringify(TWO_MODELS));
  vi.stubEnv("LLM_SAFETY_MARGIN", "1");
  vi.stubEnv("LLM_MAX_WAIT_MS", "0");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("chain selection", () => {
  it("uses the first model on the happy path", async () => {
    generateContent.mockResolvedValue(okResponse());
    const result = await call();
    expect(result.degraded).toBe(false);
    expect(result.modelUsed).toBe("gemini-3.5-flash-lite");
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it("falls through the chain when model 1 is exhausted", async () => {
    generateContent
      .mockRejectedValueOnce(rateLimitError(undefined, "Quota exceeded per day"))
      .mockResolvedValueOnce(okResponse());

    const result = await call();
    expect(result.degraded).toBe(false);
    expect(result.modelUsed).toBe("gemini-3.6-flash");
  });

  it("degrades when every model is exhausted", async () => {
    generateContent.mockRejectedValue(rateLimitError(undefined, "Quota exceeded per day"));
    const result = await call();
    expect(result.degraded).toBe(true);
    expect(result.degradedReason).toBe("no_capacity");
    // No tight retry loop: one request per model in the chain.
    expect(generateContent).toHaveBeenCalledTimes(2);
  });
});

describe("a hanging model", () => {
  it("times out one model and moves on instead of holding the whole request", async () => {
    vi.stubEnv("LLM_REQUEST_TIMEOUT_MS", "5000");
    // The live API does this: gemini-4-hydrogen accepts a request and then never
    // answers. The gateway must time that model out and try the next one.
    generateContent
      .mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            setTimeout(() => reject({ name: "TimeoutError", message: "timed out" }), 25);
          }),
      )
      .mockResolvedValueOnce(okResponse());

    const result = await call();
    expect(result.degraded).toBe(false);
    expect(result.modelUsed).toBe("gemini-3.6-flash");
  });
});

describe("429 handling", () => {
  it("parses retryDelay, cools the model down and does not retry it", async () => {
    generateContent
      .mockRejectedValueOnce(rateLimitError("21s"))
      .mockResolvedValueOnce(okResponse());

    const result = await call();
    expect(result.modelUsed).toBe("gemini-3.6-flash");
    expect(generateContent).toHaveBeenCalledTimes(2);

    const { memoryUsageStore } = await import("@/lib/llm/store-memory");
    const snapshot = await memoryUsageStore().snapshot("gemini-3.5-flash-lite");
    expect(snapshot?.cooldownUntil).toBeGreaterThan(Date.now());
  });

  it("marks the model exhausted until the Pacific reset when the daily quota is gone", async () => {
    generateContent.mockRejectedValue(rateLimitError(undefined, "Quota exceeded per day"));
    await call();

    const { memoryUsageStore } = await import("@/lib/llm/store-memory");
    const { nextPacificMidnight } = await import("@/lib/llm/time");
    const snapshot = await memoryUsageStore().snapshot("gemini-3.5-flash-lite");
    // Within a few milliseconds of the next Pacific midnight.
    expect(Math.abs((snapshot?.exhaustedUntil ?? 0) - nextPacificMidnight())).toBeLessThan(2_000);
  });
});

describe("rate windows", () => {
  it("diverts after the effective RPM is spent", async () => {
    vi.stubEnv("LLM_MODEL_CHAIN", JSON.stringify([{ id: "gemini-3.6-flash", rpm: 2, tpm: 250_000, rpd: 20 }, { id: "gemini-3.5-flash-lite", rpm: 15, tpm: 250_000, rpd: 500 }]));
    // No short-wait budget, so a full RPM window diverts immediately.
    vi.stubEnv("LLM_MAX_WAIT_MS", "0");
    generateContent.mockResolvedValue(okResponse());

    const gateway = await importGateway();
    const first = await gateway.callLLM({
      task: "itinerary",
      schema,
      systemPrompt: "test",
      payload: { n: 1 },
      maxOutputTokens: 500,
      tokenEstimate: 10,
    });
    const second = await gateway.callLLM({
      task: "itinerary",
      schema,
      systemPrompt: "test",
      payload: { n: 2 },
      maxOutputTokens: 500,
      tokenEstimate: 10,
    });
    const third = await gateway.callLLM({
      task: "itinerary",
      schema,
      systemPrompt: "test",
      payload: { n: 3 },
      maxOutputTokens: 500,
      tokenEstimate: 10,
    });

    expect(first.modelUsed).toBe("gemini-3.6-flash");
    expect(second.modelUsed).toBe("gemini-3.6-flash");
    // The 3rd call cannot use the 2-RPM model, so it is diverted.
    expect(third.modelUsed).toBe("gemini-3.5-flash-lite");
  });
});

describe("escalation on invalid output", () => {
  it("escalates to the next model exactly once", async () => {
    generateContent
      .mockResolvedValueOnce({ text: "not json", candidates: [{ finishReason: "STOP" }] })
      .mockResolvedValueOnce(okResponse());

    const result = await call();
    expect(result.degraded).toBe(false);
    expect(result.modelUsed).toBe("gemini-3.6-flash");
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it("gives up after two attempts rather than looping", async () => {
    generateContent.mockResolvedValue({ text: '{"ok": "nope"}', candidates: [{ finishReason: "STOP" }] });
    const result = await call();
    expect(result.degraded).toBe(true);
    expect(generateContent).toHaveBeenCalledTimes(2);
  });
});

describe("cache and coalescing", () => {
  it("a cache hit consumes no quota", async () => {
    generateContent.mockResolvedValue(okResponse());
    const gateway = await importGateway();
    const { memoryUsageStore } = await import("@/lib/llm/store-memory");

    const payload = { days: 4, same: true };
    const first = await gateway.callLLM({
      task: "itinerary",
      schema,
      systemPrompt: "test",
      payload,
      maxOutputTokens: 500,
      tokenEstimate: 10,
    });
    const afterFirst = await memoryUsageStore().snapshot("gemini-3.5-flash-lite");

    const second = await gateway.callLLM({
      task: "itinerary",
      schema,
      systemPrompt: "test",
      payload,
      maxOutputTokens: 500,
      tokenEstimate: 10,
    });
    const afterSecond = await memoryUsageStore().snapshot("gemini-3.5-flash-lite");

    expect(first.fromCache).toBe(false);
    expect(second.fromCache).toBe(true);
    expect(generateContent).toHaveBeenCalledTimes(1);
    expect(afterSecond?.windowRequests).toBe(afterFirst?.windowRequests);
  });

  it("coalesces identical concurrent calls into one request", async () => {
    generateContent.mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve(okResponse()), 10)),
    );
    const gateway = await importGateway();

    const [a, b] = await Promise.all([
      gateway.callLLM({
        task: "itinerary",
        schema,
        systemPrompt: "test",
        payload: { concurrent: true },
        maxOutputTokens: 500,
        tokenEstimate: 10,
      }),
      gateway.callLLM({
        task: "itinerary",
        schema,
        systemPrompt: "test",
        payload: { concurrent: true },
        maxOutputTokens: 500,
        tokenEstimate: 10,
      }),
    ]);

    expect(a.data).toEqual(b.data);
    expect(generateContent).toHaveBeenCalledTimes(1);
  });
});

describe("call budget", () => {
  it("refuses a call once the budget is spent", async () => {
    generateContent.mockResolvedValue(okResponse());
    const gateway = await importGateway();
    const { createBudget } = await import("@/lib/llm/budget");
    const budget = createBudget("plan", 1);

    const first = await gateway.callLLM({
      task: "itinerary",
      schema,
      systemPrompt: "test",
      payload: { a: 1 },
      maxOutputTokens: 500,
      tokenEstimate: 10,
      budget,
    });
    const second = await gateway.callLLM({
      task: "itinerary",
      schema,
      systemPrompt: "test",
      payload: { b: 2 },
      maxOutputTokens: 500,
      tokenEstimate: 10,
      budget,
    });

    expect(first.degraded).toBe(false);
    expect(second.degraded).toBe(true);
    expect(second.degradedReason).toBe("budget");
    expect(budget.used).toBe(1);
  });
});
