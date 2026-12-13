import { describe, expect, it } from "vitest";

import { GLOBAL_FOOD_DOMAINS, foodSourcePlan } from "@/lib/search/food-sources";

describe("Tavily food source plan", () => {
  it("keeps the Indian plan and query budget", () => {
    const plan = foodSourcePlan({
      destination: "Jaipur",
      isForeign: false,
      foodPreference: "Veg",
      wantsMany: true,
      monthYear: "December 2026",
    });
    expect(plan.mode).toBe("india");
    expect(plan.queries).toHaveLength(4);
    expect(plan.queries[0].query).toContain("price for two");
    expect(plan.queries.every((item) => !item.domains)).toBe(true);
  });

  it("uses open web first for foreign cities", () => {
    const plan = foodSourcePlan({
      destination: "Singapore",
      currency: "SGD",
      isForeign: true,
      wantsMany: true,
    });
    expect(plan.mode).toBe("foreign");
    expect(plan.queries).toHaveLength(4);
    expect(plan.queries[0].query).toContain("average meal price SGD");
    expect(plan.queries[0].domains).toBeUndefined();
    expect(plan.queries[1].domains).toEqual(GLOBAL_FOOD_DOMAINS);
    expect(plan.queries.filter((item) => item.domains?.length)).toHaveLength(1);
  });

  it("does not add a query for short trips", () => {
    const plan = foodSourcePlan({
      destination: "Bangkok",
      currency: "THB",
      isForeign: true,
      wantsMany: false,
    });
    expect(plan.queries).toHaveLength(2);
    expect(plan.queries[1].domains).toEqual(GLOBAL_FOOD_DOMAINS);
  });

  it("treats an unknown destination as foreign and adds dietary queries", () => {
    const plan = foodSourcePlan({
      destination: "Atlantis",
      currency: "USD",
      wantsMany: true,
      dietaryRestriction: "Vegan",
    });
    expect(plan.mode).toBe("foreign");
    expect(plan.queries[0].query).toContain("vegetarian friendly");
    expect(plan.queries[3].query).toContain("Indian vegetarian");
  });

  it("adds halal wording", () => {
    const plan = foodSourcePlan({
      destination: "Dubai",
      currency: "AED",
      isForeign: true,
      foodPreference: "Halal",
      wantsMany: true,
    });
    expect(plan.queries[0].query).toContain("halal");
    expect(plan.queries[3].query).toContain("halal");
  });
});
