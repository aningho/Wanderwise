import { beforeEach, describe, expect, it, vi } from "vitest";

import { sanitizeCombined } from "@/lib/enrichment/sanitize";
import type { ResearchResult } from "@/lib/search/tavily";
import type { FoodCandidate } from "@/lib/food/types";

const callLLM = vi.fn();

vi.mock("@/lib/llm/gateway", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/llm/gateway")>();
  return { ...actual, callLLM: (input: unknown) => callLLM(input) };
});

const research: ResearchResult = {
  queries: ["Singapore food"],
  results: [
    {
      title: "Singapore food guide",
      url: "https://example.com/singapore-food",
      content:
        "Lau Pa Sat is a hawker centre with satay from S$6 per dish. Maxwell Food Centre serves chicken rice at about S$5 per person.",
    },
  ],
  sources: [{ title: "Singapore food guide", url: "https://example.com/singapore-food" }],
  searchedAt: "2026-12-13T00:00:00.000Z",
  cached: false,
};

const googleCandidate: FoodCandidate = {
  id: "google-sg-1",
  name: "Google Only Place",
  source: "google_places",
  placeId: "sg-google-1",
  area: "Singapore",
  cuisine: "Local",
  types: ["restaurant"],
  rating: 4.4,
  ratingCount: 1200,
  priceLocal: { min: 12, currency: "SGD" },
  priceUnit: "per_person",
  priceStatus: "found",
  dietaryTags: [],
  mapsUrl: "https://www.google.com/maps/search/?api=1&query=Google+Only+Place",
  sourceName: "Google Places",
  sourceUrl: null,
  checkedAt: "2026-12-13",
};

beforeEach(() => {
  callLLM.mockReset();
  callLLM.mockResolvedValue({
    data: {
      hotels: { options: [] },
      transport: { options: [] },
      food: {
        mustTry: ["Laksa", "Chicken rice"],
        candidates: [
          {
            name: "Lau Pa Sat",
            area: "Raffles Place",
            cuisine: "Hawker",
            priceLocal: 24,
            currency: "SGD",
            priceUnit: "for_two",
            sourceIndex: 0,
            signatureDishes: ["Satay"],
            dietaryTags: [],
          },
          {
            name: "Invented Bistro",
            area: "Nowhere",
            cuisine: "Fusion",
            priceLocal: 40,
            currency: "SGD",
            priceUnit: "per_person",
            sourceIndex: 0,
          },
          {
            name: "Maxwell Food Centre",
            area: "Chinatown",
            cuisine: "Hawker",
            priceLocal: 5,
            currency: "SGD",
            priceUnit: "per_person",
            sourceIndex: 0,
          },
        ],
      },
    },
    modelUsed: "gemini-3.5-flash-lite",
    fromCache: false,
    degraded: false,
    degradedReason: null,
    usage: { inputTokens: 10, outputTokens: 10 },
  });
});

describe("food candidate validation", () => {
  it("keeps only names present in the cited snippet", () => {
    const sanitized = sanitizeCombined(
      {
        hotels: { options: [] },
        transport: { options: [] },
        food: {
          mustTry: ["Laksa"],
          candidates: [
            { name: "Lau Pa Sat", sourceIndex: 0, priceLocal: 6, currency: "SGD", priceUnit: "per_person" },
            { name: "Invented Bistro", sourceIndex: 0, priceLocal: 40, currency: "SGD", priceUnit: "per_person" },
            { name: "Maxwell Food Centre", sourceIndex: 5, priceLocal: 5, currency: "SGD", priceUnit: "per_person" },
          ],
        },
      },
      { foodResearch: research },
    );

    expect(sanitized.food.candidates.map((candidate) => candidate.name)).toEqual(["Lau Pa Sat"]);
    expect(sanitized.food.status).toBe("partial");
    expect(sanitized.food.mustTry).toEqual(["Laksa"]);
  });

  it("normalises for-two prices and rejects bad currencies and values", () => {
    const sanitized = sanitizeCombined(
      {
        hotels: { options: [] },
        transport: { options: [] },
        food: {
          mustTry: [],
          candidates: [
            { name: "Lau Pa Sat", sourceIndex: 0, priceLocal: 24, currency: "sgd", priceUnit: "for_two" },
            { name: "Maxwell Food Centre", sourceIndex: 0, priceLocal: -5, currency: "S$", priceUnit: "per_person" },
          ],
        },
      },
      { foodResearch: research },
    );

    const lau = sanitized.food.candidates.find((candidate) => candidate.name === "Lau Pa Sat");
    const maxwell = sanitized.food.candidates.find(
      (candidate) => candidate.name === "Maxwell Food Centre",
    );
    expect(lau?.priceLocal).toBe(12);
    expect(lau?.priceUnit).toBe("per_person");
    expect(lau?.currency).toBe("SGD");
    expect(maxwell?.priceLocal).toBeNull();
    expect(maxwell?.currency).toBeNull();
  });

  it("still parses the previous per-day food shape", () => {
    const sanitized = sanitizeCombined({
      hotels: { options: [] },
      transport: { options: [] },
      food: {
        mustTry: ["Dal baati"],
        days: [{ day: 1, lunch: { name: "Old Place", typicalPrice: 200 } }],
      },
    });
    expect(sanitized.food.items[0]?.lunch?.name).toBe("Old Place");
    expect(sanitized.food.candidates).toEqual([]);
  });
});

describe("cache boundary", () => {
  it("never sends Google food names into the model payload or cache key", async () => {
    const { runCombinedEnrichment } = await import("@/lib/ai/enrichment");
    const result = await runCombinedEnrichment(
      {
        destination: "Singapore",
        country: "Singapore",
        currency: "INR",
        isForeign: true,
        days: 2,
        people: 2,
        budget: 120000,
        budgetMode: "total",
        foodPreference: "Veg",
      },
      {
        research: {
          hotels: null,
          transport: null,
          food: research,
          merged: research,
          tavilyCalls: 1,
        },
        foodSearch: Promise.resolve({
          candidates: [googleCandidate],
          requestsUsed: 1,
          mode: "foreign",
          issue: null,
        }),
      },
    );

    const request = callLLM.mock.calls[0][0] as {
      payload: Record<string, unknown>;
      cacheInput: Record<string, unknown>;
    };
    const payload = JSON.stringify(request.payload);
    const cacheInput = JSON.stringify(request.cacheInput);

    expect(payload).not.toContain("Google Only Place");
    expect(payload).not.toContain("placesFood");
    expect(cacheInput).not.toContain("Google Only Place");
    expect(payload).toContain("Lau Pa Sat");
    expect(result.data.food.items).toHaveLength(2);
    const places = result.data.food.items.flatMap((day) => [
      day.breakfast,
      day.lunch,
      day.snacks,
      day.dinner,
    ]);
    expect(places).toHaveLength(8);
    expect(result.telemetry.placesFoodCalls).toBe(1);
    expect(places.some((place) => place?.name === "Google Only Place")).toBe(true);
  });
});
