import { describe, expect, it } from "vitest";

import {
  queriesForDiscover,
  queriesForPlan,
  queriesForSafety,
  queriesForWhatIf,
} from "@/lib/ai/research";
import { generateMockPlan } from "@/lib/mock/plan";

describe("Tavily research queries", () => {
  it("builds discovery queries from the brief", () => {
    const queries = queriesForDiscover({
      from: "Chennai",
      days: 4,
      budget: 10000,
      budgetMode: "total",
      interests: ["Food", "Nature"],
    });

    expect(queries.length).toBeGreaterThanOrEqual(2);
    expect(queries[0]).toContain("Chennai");
    expect(queries[0]).toContain("4 days");
    expect(queries[0]).toContain("₹10,000");
    expect(queries[1]).toContain("Food");
  });

  it("builds destination and origin queries for a plan", () => {
    const queries = queriesForPlan(
      { from: "Chennai", days: 4 },
      { name: "Yercaud", region: "Tamil Nadu" },
    );

    expect(queries.join(" ")).toContain("Yercaud");
    expect(queries.join(" ")).toContain("Chennai");
    expect(queries.join(" ").toLowerCase()).toContain("weather");
  });

  it("builds safety queries with destination and dates", () => {
    const queries = queriesForSafety("Munnar", "2026-12-10");
    expect(queries[0]).toContain("Munnar");
    expect(queries[1]).toContain("December 2026");
    expect(queries[2].toLowerCase()).toContain("emergency");
  });

  it("searches only for what-if changes that need current facts", () => {
    const plan = generateMockPlan(
      { from: "Chennai", days: 4, budget: 10000, people: 1 },
      "Yercaud",
    );

    expect(queriesForWhatIf(plan, "It rains on Day 2").join(" ").toLowerCase()).toContain(
      "weather",
    );
    expect(queriesForWhatIf(plan, "make Day 3 slower")).toEqual([]);
  });
});
