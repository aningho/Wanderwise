import { describe, expect, it } from "vitest";

import { tripPlanSchema } from "@/lib/schemas/plan";
import { generateMockPlan } from "@/lib/mock/plan";

/**
 * Part 3.9: a saved trip that already carries enrichment is rendered from that
 * data, so reopening it makes no request.
 */

function planWithEnrichment() {
  return tripPlanSchema.parse({
    ...generateMockPlan({ to: "Udaipur", days: 3, people: 2, budget: 20000 }, "Udaipur"),
    id: "trip-1",
    createdAt: new Date().toISOString(),
    enrichment: {
      hotels: [
        {
          tier: "Budget",
          name: "Saved Hotel",
          pricePerNight: 3200,
          priceStatus: "found",
          sourceUrl: "https://example.com/h",
        },
      ],
      transport: [
        { direction: "outbound", mode: "Train", name: "Saved Train", fare: 850, fares: [] },
      ],
      food: { mustTry: ["Dal baati"], days: [{ day: 1 }] },
      checkedAt: "2026-12-09",
      fallback: false,
    },
  });
}

describe("3.9 a saved trip carries its enrichment", () => {
  it("parses the stored enrichment without losing it", () => {
    const plan = planWithEnrichment();
    expect(plan.enrichment?.hotels).toHaveLength(1);
    expect(plan.enrichment?.transport).toHaveLength(1);
    expect(plan.enrichment?.food?.mustTry).toEqual(["Dal baati"]);
    expect(plan.enrichment?.checkedAt).toBe("2026-12-09");
  });

  it("still parses a plan saved before enrichment existed", () => {
    const plan = tripPlanSchema.parse({
      ...generateMockPlan({ to: "Udaipur", days: 2 }, "Udaipur"),
      id: "trip-2",
      createdAt: new Date().toISOString(),
    });
    expect(plan.enrichment).toBeUndefined();
  });

  it("keeps a partially stored enrichment (one section only)", () => {
    const plan = tripPlanSchema.parse({
      ...generateMockPlan({ to: "Udaipur", days: 2 }, "Udaipur"),
      id: "trip-3",
      createdAt: new Date().toISOString(),
      enrichment: { hotels: [], checkedAt: "2026-12-09" },
    });
    expect(plan.enrichment?.hotels).toEqual([]);
    expect(plan.enrichment?.transport).toBeUndefined();
  });

  it("has a real budget, so a reopened trip never shows ₹0", () => {
    const plan = planWithEnrichment();
    expect(plan.budget.lines.length).toBeGreaterThan(0);
    expect(plan.budget.totalGroup.amount).toBeGreaterThan(0);
  });
});
