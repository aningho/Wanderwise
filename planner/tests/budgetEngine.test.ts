import { describe, expect, it } from "vitest";

import { autoFixBudget, calculateBudget } from "@/lib/budgetEngine";
import { generateMockPlan } from "@/lib/mock/plan";
import { emptyTripRequest, type TripRequest } from "@/lib/schemas/tripRequest";
import type { TripPlan } from "@/lib/schemas/plan";

function planWithBudget(
  target: number,
  targetMode: "per_person" | "total",
  lines: Array<[string, number]>,
): TripPlan {
  const request: TripRequest = {
    ...emptyTripRequest,
    days: 4,
    people: 2,
    budget: target,
    budgetMode: targetMode,
    startDate: "2026-12-10",
    endDate: "2026-12-13",
  };
  const plan = generateMockPlan(request, "Goa");
  return {
    ...plan,
    budget: {
      ...plan.budget,
      target,
      targetMode,
      lines: lines.map(([category, amount]) => ({
        category,
        perPerson: { amount: Math.round(amount / 2), currency: "INR", kind: "estimate" },
        groupTotal: { amount, currency: "INR", kind: "estimate" },
      })),
    },
  };
}

describe("calculateBudget", () => {
  it("uses a 5% strict reserve and zero shopping", () => {
    const plan = planWithBudget(20_000, "total", [
      ["Accommodation", 8_000],
      ["Food", 3_000],
      ["Shopping allowance", 2_000],
    ]);
    const summary = calculateBudget(plan, { strict: true });
    expect(summary.reserveRate).toBe(0.05);
    expect(summary.lines.find((line) => line.category === "Shopping allowance")?.groupTotal.amount).toBe(0);
    expect(summary.totalGroup).toBe(Math.round(11_000 * 1.1 * 1.05));
    expect(summary.status).toBe("within");
  });

  it("handles exactly on budget", () => {
    const plan = planWithBudget(11_000, "total", [["Food", 10_000]]);
    const summary = calculateBudget(plan, { strict: false });
    expect(summary.totalGroup).toBe(11_000);
    expect(summary.status).toBe("within");
    expect(summary.remaining).toBe(0);
  });

  it("handles a multi-city budget with several lines", () => {
    const plan = planWithBudget(60_000, "total", [
      ["Transport", 12_000],
      ["Accommodation", 20_000],
      ["Food", 8_000],
      ["Activities", 5_000],
    ]);
    plan.stops = [
      {
        city: "Jaipur",
        country: "India",
        nights: 2,
        startDate: "2026-12-10",
        endDate: "2026-12-11",
        lat: null,
        lng: null,
      },
      {
        city: "Udaipur",
        country: "India",
        nights: 2,
        startDate: "2026-12-12",
        endDate: "2026-12-13",
        lat: null,
        lng: null,
      },
    ];
    const summary = calculateBudget(plan, { strict: true });
    expect(summary.lines).toHaveLength(4);
    expect(summary.status).toBe("within");
  });

  it("respects a per-person target", () => {
    const plan = planWithBudget(5_000, "per_person", [["Food", 10_000]]);
    const summary = calculateBudget(plan, { strict: false });
    expect(summary.totalPerPerson).toBe(5_500);
    expect(summary.status).toBe("over");
    expect(summary.overBy).toBe(500);
  });

  it("reports an impossible budget", () => {
    const plan = planWithBudget(1_000, "total", [["Accommodation", 20_000]]);
    const summary = calculateBudget(plan, { strict: true });
    expect(summary.within).toBe(false);
    expect(summary.overBy).toBeGreaterThan(0);
  });
});

describe("autoFixBudget", () => {
  it("chooses lower-cost candidates and stops after three rounds", () => {
    const base = planWithBudget(10_000, "total", [["Accommodation", 20_000]]);
    const candidates = [15_000, 12_000, 9_000, 8_000, 7_000].map((amount, index) => ({
      label: `candidate-${index}`,
      plan: planWithBudget(10_000, "total", [["Accommodation", amount]]),
    }));
    const result = autoFixBudget(base, candidates, { strict: true, maxRounds: 3 });
    expect(result.rounds).toBe(3);
    expect(result.summary.totalGroup).toBeLessThan(calculateBudget(base, { strict: true }).totalGroup);
    expect(result.fitted).toBe(false);
  });
});
