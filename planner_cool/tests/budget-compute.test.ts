import { describe, expect, it } from "vitest";

import { computeBudget, computationToBudget, parseBudgetInput } from "@/lib/budget/compute";
import { getTripTargets } from "@/lib/ai/trip-targets";

/**
 * Part 3.7: the budget must never print ₹0, must work with enrichment missing,
 * and must recompute without a model call.
 */

const baseRequest = {
  to: "Jaipur",
  from: "Mumbai",
  days: 3,
  people: 2,
  budget: 20000,
  budgetMode: "total" as const,
  budgetStyle: "Balanced" as const,
  travelType: "Round Trip" as const,
  travelModes: ["Train" as const],
};

describe("the ₹0 bug", () => {
  it("shows the traveller's budget and a real total with no enrichment", () => {
    const targets = getTripTargets(baseRequest);
    const computation = computeBudget({ request: baseRequest, targets });

    expect(computation.totalBudget).toBe(20000);
    // Every category has a number, so the total can never be 0.
    expect(computation.estimatedTotal).toBeGreaterThan(0);
    expect(computation.breakdown).toHaveLength(5);
    for (const line of computation.breakdown) {
      expect(line.amount).toBeGreaterThan(0);
      expect(["found", "estimate", "na"]).toContain(line.type);
    }
  });

  it("produces budget lines the existing UI can render", () => {
    const targets = getTripTargets(baseRequest);
    const budget = computationToBudget(
      computeBudget({ request: baseRequest, targets }),
      "Balanced",
      2,
    );

    expect(budget.lines.length).toBe(5);
    expect(budget.lines.every((line) => line.groupTotal.amount > 0)).toBe(true);
    expect(budget.totalGroup.amount).toBeGreaterThan(0);
    expect(budget.target).toBe(20000);
    // Status must agree with the numbers rather than defaulting to "none".
    expect(["within", "over"]).toContain(budget.status);
    if (budget.status === "over") expect(budget.overBy?.amount).toBeGreaterThan(0);
    // Group is double the per-person column for two travellers.
    expect(budget.totalGroup.amount).toBeGreaterThan(budget.totalPerPerson.amount);
  });

  it("marks a category found only when enrichment supplied it", () => {
    const targets = getTripTargets(baseRequest);
    const computation = computeBudget({
      request: baseRequest,
      targets,
      enrichment: { hotelNightFound: 3200, mealFound: 600, transportFound: 1700 },
    });
    const stay = computation.breakdown.find((line) => line.category === "stay");
    const food = computation.breakdown.find((line) => line.category === "food");
    const transport = computation.breakdown.find((line) => line.category === "transport");
    const activities = computation.breakdown.find((line) => line.category === "activities");

    expect(stay?.type).toBe("found");
    expect(food?.type).toBe("found");
    expect(transport?.type).toBe("found");
    // Activities are never from enrichment, so they stay an estimate.
    expect(activities?.type).toBe("estimate");
  });

  it("adds intercity and flight lines without treating NA as free", () => {
    const targets = getTripTargets(baseRequest);
    const base = computeBudget({ request: baseRequest, targets });
    const withExtras = computeBudget({
      request: baseRequest,
      targets,
      extras: [
        {
          label: "Intercity travel",
          amountPerPerson: 1_000,
          type: "estimate",
          note: "Midpoint of the ranges.",
        },
        {
          label: "Home flights",
          amountPerPerson: 0,
          type: "na",
          note: "No fare loaded.",
        },
      ],
    });

    expect(withExtras.estimatedTotal).toBe(base.estimatedTotal + 2_000);
    expect(withExtras.extraLines).toHaveLength(2);
    expect(withExtras.extraLines?.[0]?.amount).toBe(2_000);
    expect(withExtras.extraLines?.[1]?.type).toBe("na");

    const budget = computationToBudget(withExtras, "Balanced", 2);
    expect(budget.lines).toHaveLength(7);
    const flights = budget.lines.find((line) => line.category === "Home flights");
    expect(flights?.groupTotal.amount).toBe(0);
    expect(flights?.priceStatus).toBe("na");
  });

  it("computes over/remaining against the traveller's own target", () => {
    const targets = getTripTargets(baseRequest);
    const computation = computeBudget({
      request: { ...baseRequest, budget: 1000 },
      targets,
    });
    expect(computation.overBy).not.toBeNull();
    expect(computation.overBy).toBeGreaterThan(0);
    expect(computation.remaining).toBe(0);
  });

  it("is stable across two runs (no randomness, no model)", () => {
    const targets = getTripTargets(baseRequest);
    const first = computeBudget({ request: baseRequest, targets });
    const second = computeBudget({ request: baseRequest, targets });
    expect(first.estimatedTotal).toBe(second.estimatedTotal);
    expect(first.breakdown).toEqual(second.breakdown);
  });
});

describe("budget input parsing", () => {
  it("parses a rupee string with separators", () => {
    expect(parseBudgetInput("₹20,000")).toBe(20000);
    expect(parseBudgetInput("20000")).toBe(20000);
    expect(parseBudgetInput("  ₹ 1,25,000 ")).toBe(125000);
    expect(parseBudgetInput(20000)).toBe(20000);
    expect(parseBudgetInput("")).toBeNull();
    expect(parseBudgetInput("abc")).toBeNull();
    expect(parseBudgetInput(0)).toBeNull();
  });
});
