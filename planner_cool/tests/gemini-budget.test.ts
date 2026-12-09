import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

/**
 * Regression tests for the "response was cut off" bug.
 *
 * Long trips produce long JSON, so an output cap that is too small truncates the
 * answer mid-object. The gateway now:
 *  - asks for the task's real ceiling instead of a guess
 *  - treats a MAX_TOKENS finish as truncation, reports it, and never retries the
 *    same prompt, because retrying cannot widen the window
 *  - never silently returns half an object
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

const schema = z.object({ ok: z.boolean() });

async function run() {
  const { callLLM } = await import("@/lib/llm/gateway");
  const { clearLlmCache } = await import("@/lib/llm/cache");
  const { resetMemoryUsage } = await import("@/lib/llm/store-memory");
  const { resetGates } = await import("@/lib/llm/gateway");
  clearLlmCache();
  resetMemoryUsage();
  resetGates();
  return callLLM({
    task: "itinerary",
    schema,
    systemPrompt: "test",
    payload: { days: 7 },
    maxOutputTokens: 65_536,
    tokenEstimate: 10,
  });
}

beforeEach(() => {
  generateContent.mockReset();
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.stubEnv("MOCK_AI", "false");
  vi.stubEnv("TAVILY_API_KEY", "tvly-test");
  // Two models, so an escalation has somewhere to escalate to.
  vi.stubEnv(
    "LLM_MODEL_CHAIN",
    JSON.stringify([{ id: "gemini-3.5-flash-lite" }, { id: "gemini-3.6-flash" }]),
  );
  vi.stubEnv("LLM_USAGE_STORE", "memory");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("gateway output budget", () => {
  it("passes the requested output ceiling through untouched", async () => {
    generateContent.mockResolvedValue({
      text: JSON.stringify({ ok: true }),
      candidates: [{ finishReason: "STOP" }],
      usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 },
    });

    await run();

    const config = generateContent.mock.calls[0][0].config;
    // A 21-day plan measured ~32k output tokens. Anything smaller truncates.
    expect(config.maxOutputTokens).toBe(65_536);
    // Text generation should not spend thinking budget.
    expect(config.thinkingConfig).toEqual({ thinkingLevel: "MINIMAL" });
  });
});

describe("truncated responses", () => {
  it("reports truncation as degraded and does not retry the same prompt", async () => {
    generateContent.mockResolvedValue({
      text: '{"ok": tru',
      candidates: [{ finishReason: "MAX_TOKENS" }],
      usageMetadata: { candidatesTokenCount: 65_536 },
    });

    const result = await run();
    expect(result.degraded).toBe(true);
    // One network call: retrying a truncation cannot help.
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it("escalates once on unparseable output, then succeeds", async () => {
    generateContent
      .mockResolvedValueOnce({
        text: "not json at all",
        candidates: [{ finishReason: "STOP" }],
        usageMetadata: {},
      })
      .mockResolvedValueOnce({
        text: JSON.stringify({ ok: true }),
        candidates: [{ finishReason: "STOP" }],
        usageMetadata: {},
      });

    const result = await run();
    expect(result.degraded).toBe(false);
    expect(result.data).toEqual({ ok: true });
    expect(generateContent).toHaveBeenCalledTimes(2);
  });
});
