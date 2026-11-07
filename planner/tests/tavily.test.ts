import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clearCache } from "@/lib/ai/cache";
import { AiError } from "@/lib/ai/errors";
import { searchTavily } from "@/lib/search/tavily";

function jsonResponse(payload: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  } as Response;
}

describe("Tavily search", () => {
  beforeEach(() => {
    clearCache();
    vi.stubEnv("TAVILY_API_KEY", "tvly-test-key");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("calls Tavily with bearer auth and deduplicates sources", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        results: [
          {
            title: "Yercaud travel guide",
            url: "https://example.com/yercaud",
            content: "Current entry fees and weather for Yercaud.",
            score: 0.9,
            published_date: "Mon, 02 Nov 2026 10:00:00 GMT",
          },
          {
            title: "Duplicate result",
            url: "https://example.com/yercaud",
            content: "Same URL should be ignored.",
          },
          {
            title: "Invalid link",
            url: "javascript:alert(1)",
            content: "This should be skipped.",
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const research = await searchTavily(["Yercaud weather", "Yercaud weather"], {
      maxResults: 3,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.tavily.com/search");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer tvly-test-key",
    );
    expect(JSON.parse(String(init.body)).max_results).toBe(3);

    expect(research.queries).toEqual(["Yercaud weather"]);
    expect(research.results).toHaveLength(1);
    expect(research.sources).toEqual([
      { title: "Yercaud travel guide", url: "https://example.com/yercaud" },
    ]);
  });

  it("surfaces a free-tier rate limit without leaking the key", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({}, 429)));

    await expect(searchTavily(["test query"])).rejects.toMatchObject({
      name: "AiError",
      status: 429,
    });

    try {
      await searchTavily(["another query"]);
    } catch (error) {
      expect(error).toBeInstanceOf(AiError);
      expect(String(error)).not.toContain("tvly-test-key");
    }
  });
});
