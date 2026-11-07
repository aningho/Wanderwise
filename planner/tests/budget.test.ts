import { describe, expect, it } from "vitest";

import {
  applyBudgetStyle,
  budgetStatus,
  budgetStatusLabel,
  money,
  recalculateBudget,
} from "@/lib/budget";
import type { Budget } from "@/lib/schemas/plan";

function baseBudget(target: number | null = 5000): Budget {
  return {
    style: "Balanced",
    currency: "INR",
    lines: [
      { category: "Transport", perPerson: money(1000), groupTotal: money(2000) },
      { category: "Accommodation", perPerson: money(800), groupTotal: money(1600) },
      { category: "Food", perPerson: money(500), groupTotal: money(1000) },
      { category: "Activities", perPerson: money(300), groupTotal: money(600) },
      { category: "Shopping allowance", perPerson: money(200), groupTotal: money(400) },
      { category: "Other", perPerson: money(100), groupTotal: money(200) },
    ],
    totalPerPerson: money(0),
    totalGroup: money(0),
    emergencyReserve: money(0),
    target,
    targetMode: target ? "total" : null,
    status: "none",
    overBy: null,
    cutCosts: ["Take the train"],
  };
}

describe("budget totals", () => {
  it("recalculates totals from lines plus a 10% reserve", () => {
    const budget = recalculateBudget(baseBudget());
    expect(budget.totalPerPerson.amount).toBe(3190);
    expect(budget.totalGroup.amount).toBe(6380);
    expect(budget.emergencyReserve.amount).toBe(290);
    expect(budget.status).toBe("over");
    expect(budget.overBy?.amount).toBe(1380);
  });

  it("shows a fit status for per-person targets", () => {
    const budget = recalculateBudget({
      ...baseBudget(3500),
      targetMode: "per_person",
    });
    expect(budget.status).toBe("within");
    expect(budget.overBy).toBeNull();
  });

  it("scales costs relative to the current style and round-trips", () => {
    const balanced = recalculateBudget(baseBudget());
    const budgetFriendly = applyBudgetStyle(balanced, "Budget-friendly");
    expect(budgetFriendly.style).toBe("Budget-friendly");
    expect(budgetFriendly.totalGroup.amount).toBeLessThan(balanced.totalGroup.amount);

    const backToBalanced = applyBudgetStyle(budgetFriendly, "Balanced");
    expect(backToBalanced.totalGroup.amount).toBeGreaterThan(budgetFriendly.totalGroup.amount);
    expect(Math.abs(backToBalanced.totalGroup.amount - balanced.totalGroup.amount)).toBeLessThanOrEqual(2);
  });

  it("handles missing targets and labels", () => {
    expect(budgetStatus(1000, 2000, null, null)).toEqual({ status: "none", overBy: null });
    const budget = recalculateBudget(baseBudget(null));
    expect(budgetStatusLabel(budget)).toBe("Budget estimate");
  });
});
