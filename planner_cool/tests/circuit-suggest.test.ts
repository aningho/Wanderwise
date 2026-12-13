import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/llm/gateway", () => ({
  callLLM: vi.fn(),
}));

import { callLLM } from "@/lib/llm/gateway";
import { createBudget } from "@/lib/llm/budget";
import { suggestCircuit } from "@/lib/circuit/suggest";
import { countryByIso2 } from "@/lib/geo/countries";

const france = countryByIso2("FR")!;
const portugal = countryByIso2("PT")!;

function llmResult(overrides: Record<string, unknown> = {}) {
  return {
    data: {
      cities: [
        {
          name: "Lisbon",
          nights: 4,
          role: "hub",
          whyThisMix: "Capital energy and nearby coast.",
          famousAnchors: ["Old town", "Riverfront"],
          gemThemes: ["Small tiled streets", "Local seafood counters"],
        },
        {
          name: "Porto",
          nights: 4,
          role: "culture",
          whyThisMix: "Historic streets and a slower riverfront.",
          famousAnchors: ["Riverside quarter", "Bookshop district"],
          gemThemes: ["Neighbourhood bakeries", "Small art spaces"],
        },
      ],
      notes: "Two cities linked by rail.",
    },
    modelUsed: "test",
    fromCache: false,
    degraded: false,
    degradedReason: null,
    usage: { inputTokens: 0, outputTokens: 0 },
    ...overrides,
  };
}

describe("circuit suggestion", () => {
  it("uses a saved package circuit with zero model calls", async () => {
    const result = await suggestCircuit({
      country: france,
      days: 9,
      pace: "Balanced",
      interests: ["History", "Food"],
      discoveryMode: "balanced",
      budget: createBudget("test", 1),
    });
    expect(result.preset).toBe(true);
    expect(result.geminiCalls).toBe(0);
    expect(result.cities.map((city) => city.name)).toEqual(["Paris", "Lyon", "Nice"]);
    expect(result.cities.reduce((sum, city) => sum + city.nights, 0)).toBe(8);
    expect(callLLM).not.toHaveBeenCalled();
  });

  it("makes one model call for a country without a package", async () => {
    vi.mocked(callLLM).mockResolvedValue(llmResult() as never);
    const budget = createBudget("test", 1);
    const result = await suggestCircuit({
      country: portugal,
      days: 8,
      pace: "Balanced",
      interests: ["Food", "History"],
      discoveryMode: "balanced",
      budget,
    });

    expect(callLLM).toHaveBeenCalledOnce();
    expect(result.geminiCalls).toBe(1);
    expect(result.cities.map((city) => city.name)).toEqual(["Lisbon", "Porto"]);
    expect(result.cities.reduce((sum, city) => sum + city.nights, 0)).toBe(7);
    const call = vi.mocked(callLLM).mock.calls[0][0];
    expect(call.task).toBe("circuit");
    expect(call.cacheKey).toContain("circuit:v1:PT");
  });

  it("falls back to a deterministic circuit when geocoding leaves too few cities", async () => {
    vi.mocked(callLLM).mockResolvedValue(
      llmResult({
        data: {
          cities: [
            {
              name: "Atlantis",
              nights: 4,
              role: "hub",
              whyThisMix: "Invented.",
              famousAnchors: ["Nowhere"],
              gemThemes: ["Nothing", "Nothing else"],
            },
            {
              name: "Nowhere",
              nights: 4,
              role: "culture",
              whyThisMix: "Invented.",
              famousAnchors: ["Nowhere"],
              gemThemes: ["Nothing", "Nothing else"],
            },
          ],
          notes: "",
        },
      }) as never,
    );

    const result = await suggestCircuit({
      country: portugal,
      days: 6,
      pace: "Balanced",
      interests: [],
      discoveryMode: "balanced",
      budget: createBudget("test", 1),
    });
    expect(result.cities.length).toBeGreaterThanOrEqual(2);
    expect(result.cities.every((city) => city.countryIso2 === "PT")).toBe(true);
  });
});
