import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { clearCache } from "@/lib/ai/cache";
import { AiError } from "@/lib/ai/errors";

/**
 * Regression tests for the "Gemini returned an invalid plan" bug.
 *
 * Long trips produce long JSON. With a small maxOutputTokens the response was
 * cut off mid-object, JSON.parse failed, and the user saw "invalid plan" even
 * though Gemini was working correctly. These tests pin the two behaviours that
 * matter: we ask for a realistic output budget, and a truncated answer is
 * reported as truncation (and not retried pointlessly).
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
  GoogleGenAI: class {
    models = { generateContent: (...args: unknown[]) => generateContent(...args) };
  },
}));

const schema = z.object({ ok: z.boolean() });

async function run() {
  const { generateStructured } = await import("@/lib/ai/gemini");
  return generateStructured({
    schema,
    systemPrompt: "test",
    payload: { days: 7 },
  });
}

beforeEach(() => {
  clearCache();
  generateContent.mockReset();
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.stubEnv("MOCK_AI", "false");
  vi.stubEnv("TAVILY_API_KEY", "tvly-test");
  vi.stubEnv("GEMINI_MODEL", "gemini-3.5-flash-lite");
  vi.stubEnv("GEMINI_FALLBACK_MODEL", "gemini-3.6-flash");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Gemini output budget", () => {
  it("always requests the full model ceiling", async () => {
    generateContent.mockResolvedValue({
      text: JSON.stringify({ ok: true }),
      candidates: [{ finishReason: "STOP" }],
      usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 },
    });

    await run();

    const config = generateContent.mock.calls[0][0].config;
    // A 21-day plan measured ~32k output tokens. Anything smaller truncates.
    expect(config.maxOutputTokens).toBe(65_536);
  });
});

describe("truncated responses", () => {
  it("reports truncation clearly and does not retry the same prompt", async () => {
    generateContent.mockResolvedValue({
      text: '{"ok": tru',
      candidates: [{ finishReason: "MAX_TOKENS" }],
      usageMetadata: { candidatesTokenCount: 65_536 },
    });

    await expect(run()).rejects.toBeInstanceOf(AiError);
    await expect(run()).rejects.toMatchObject({
      message: expect.stringMatching(/too long/i),
    });

    // Two runs above, but no correction retry was wasted on a truncation:
    // each run makes exactly one model call.
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it("keeps the existing retry for a non-truncated format error", async () => {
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
    expect(result.data).toEqual({ ok: true });
    expect(generateContent).toHaveBeenCalledTimes(2);
  });
});
