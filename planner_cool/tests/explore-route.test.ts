import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/llm/gateway", () => ({
  callLLM: vi.fn(),
}));

import { POST } from "@/app/api/explore/route";
import { callLLM } from "@/lib/llm/gateway";
import { resetRateLimits } from "@/lib/rateLimit";
import type { ExploreResponse } from "@/lib/explore/types";

const ideas = [
  {
    city: "Jaipur",
    country: "India",
    highlights: ["Amber Fort", "City Palace"],
    lesserKnownPick: "Small stepwell walks",
    whyItFits: "Historic lanes suit an old-buildings search.",
    idealDays: 5,
    bestMonths: "Oct–Mar",
  },
  {
    city: "Kochi",
    country: "India",
    highlights: ["Fort Kochi", "Backwater ferries"],
    lesserKnownPick: "Village toddy kitchens",
    whyItFits: "Old warehouses and quiet lanes fit the curiosity.",
    idealDays: 4,
    bestMonths: "Sep–Mar",
  },
  {
    city: "Paris",
    country: "France",
    highlights: ["Seine walks", "Latin Quarter"],
    lesserKnownPick: "Small reading rooms",
    whyItFits: "Historic libraries and bookshops are part of daily life.",
    idealDays: 6,
    bestMonths: "Apr–Jun",
  },
  {
    city: "Bangkok",
    country: "Thailand",
    highlights: ["Old town temples", "River ferries"],
    lesserKnownPick: "Local morning markets",
    whyItFits: "Street food and old shophouse streets match the search.",
    idealDays: 5,
    bestMonths: "Nov–Mar",
  },
];

function request(body: unknown, ip = "10.0.0.1"): Request {
  return new Request("http://localhost/api/explore", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

function llmResult(overrides: Record<string, unknown> = {}) {
  return {
    data: { ideas },
    modelUsed: "gemini-test",
    fromCache: false,
    degraded: false,
    degradedReason: null,
    usage: { inputTokens: 100, outputTokens: 200 },
    ...overrides,
  };
}

beforeEach(() => {
  resetRateLimits();
  vi.mocked(callLLM).mockReset();
});

describe("POST /api/explore", () => {
  it("makes one model call and enforces the mix scope", async () => {
    vi.mocked(callLLM).mockResolvedValue(llmResult() as never);

    const response = await POST(
      request({ q: "Old Libraries", from: "Mumbai", scope: "mix" }),
    );
    expect(response.status).toBe(200);

    const body = (await response.json()) as ExploreResponse;
    expect(body.ideas).toHaveLength(4);
    expect(body.ideas.filter((idea) => idea.scope === "domestic")).toHaveLength(2);
    expect(body.ideas.filter((idea) => idea.scope === "international")).toHaveLength(2);
    expect(body.homeCountry).toBe("IN");
    expect(body.scope).toBe("mix");
    expect(body.source).toBe("gemini");
    expect(body.cached).toBe(false);
    expect(body.ideas.every((idea) => idea.travel)).toBe(true);

    expect(callLLM).toHaveBeenCalledOnce();
    const call = vi.mocked(callLLM).mock.calls[0][0];
    expect(call.task).toBe("explore");
    expect(call.cacheKey).toBe("explore:v1:old libraries:mix:IN");
    expect(call.cacheInput).toEqual({
      query: "old libraries",
      scope: "mix",
      homeCountry: "IN",
    });
  });

  it("returns four domestic ideas for the In India scope", async () => {
    vi.mocked(callLLM).mockResolvedValue(llmResult() as never);

    const response = await POST(request({ q: "forts", scope: "india" }, "10.0.0.2"));
    const body = (await response.json()) as ExploreResponse;
    expect(body.ideas).toHaveLength(4);
    expect(body.ideas.every((idea) => idea.scope === "domestic")).toBe(true);
    expect(body.ideas.every((idea) => idea.countryIso2 === "IN")).toBe(true);
  });

  it("returns four international ideas for the Abroad scope", async () => {
    vi.mocked(callLLM).mockResolvedValue(llmResult() as never);

    const response = await POST(request({ q: "old libraries", scope: "abroad" }, "10.0.0.3"));
    const body = (await response.json()) as ExploreResponse;
    expect(body.ideas).toHaveLength(4);
    expect(body.ideas.every((idea) => idea.scope === "international")).toBe(true);
  });

  it("reports a cached answer", async () => {
    vi.mocked(callLLM).mockResolvedValue(llmResult({ fromCache: true }) as never);

    const response = await POST(request({ q: "old libraries", scope: "mix" }, "10.0.0.4"));
    const body = (await response.json()) as ExploreResponse;
    expect(body.cached).toBe(true);
  });

  it("falls back to package ideas when the model is unavailable", async () => {
    vi.mocked(callLLM).mockResolvedValue(
      llmResult({ data: undefined, degraded: true, degradedReason: "no_capacity" }) as never,
    );

    const response = await POST(
      request({ q: "old libraries", from: "Mumbai", scope: "india" }, "10.0.0.5"),
    );
    const body = (await response.json()) as ExploreResponse;
    expect(body.ideas).toHaveLength(4);
    expect(body.source).toBe("packages");
    expect(body.ideas.every((idea) => idea.packageId)).toBe(true);
    expect(body.ideas.some((idea) => idea.travel)).toBe(true);
  });

  it("validates the request", async () => {
    const response = await POST(request({ q: "", scope: "mix" }, "10.0.0.6"));
    expect(response.status).toBe(400);
    expect(callLLM).not.toHaveBeenCalled();
  });

  it("makes no network provider calls of its own", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    vi.mocked(callLLM).mockResolvedValue(llmResult() as never);

    await POST(request({ q: "old libraries", from: "Mumbai", scope: "mix" }, "10.0.0.7"));
    expect(callLLM).toHaveBeenCalledOnce();
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
