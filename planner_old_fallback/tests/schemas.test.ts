import { describe, expect, it } from "vitest";

import { toGeminiResponseSchema } from "@/lib/ai/gemini";
import { generateMockDiscover } from "@/lib/mock/discover";
import { generateMockPlan, generateMockWhatIf } from "@/lib/mock/plan";
import {
  discoverContentSchema,
  tripPlanContentSchema,
  tripPlanSchema,
} from "@/lib/schemas/plan";
import {
  discoverRequestSchema,
  planRequestSchema,
  tripRequestSchema,
} from "@/lib/schemas/tripRequest";

describe("request schemas", () => {
  it("accepts a completely empty request", () => {
    expect(tripRequestSchema.safeParse({}).success).toBe(true);
  });

  it("accepts a partial request with optional fields", () => {
    expect(
      tripRequestSchema.safeParse({
        from: "Chennai",
        days: 4,
        interests: ["Food", "Nature"],
        health: { allergies: "peanuts" },
      }).success,
    ).toBe(true);
  });

  it("rejects overlong text and invalid enums", () => {
    expect(
      tripRequestSchema.safeParse({ specialInterests: "x".repeat(501) }).success,
    ).toBe(false);
    expect(tripRequestSchema.safeParse({ interests: ["Time travel"] }).success).toBe(false);
    expect(tripRequestSchema.safeParse({ days: 22 }).success).toBe(false);
    expect(tripRequestSchema.safeParse({ budget: -1 }).success).toBe(false);
  });

  it("rejects unknown fields", () => {
    expect(
      tripRequestSchema.safeParse({ from: "Chennai", passportNumber: "X123" }).success,
    ).toBe(false);
    expect(
      discoverRequestSchema.safeParse({ request: {}, unexpected: true }).success,
    ).toBe(false);
  });

  it("validates the plan body", () => {
    expect(
      planRequestSchema.safeParse({
        request: { from: "Chennai" },
        destination: { name: "Yercaud" },
      }).success,
    ).toBe(true);
    expect(
      planRequestSchema.safeParse({ request: {}, destination: { name: "" } }).success,
    ).toBe(false);
  });
});

describe("mock output", () => {
  const request = {
    mode: "plan" as const,
    from: "Chennai",
    days: 4,
    budget: 10000,
    budgetMode: "total" as const,
    people: 1,
  };

  it("produces three schema-valid discoveries", () => {
    const result = generateMockDiscover(request);
    expect(result.recommendations).toHaveLength(3);
    expect(
      discoverContentSchema.safeParse({
        recommendations: result.recommendations,
        assumptions: result.assumptions,
        sources: result.sources,
      }).success,
    ).toBe(true);
    for (const recommendation of result.recommendations) {
      expect(recommendation.matchScore).toBeGreaterThan(0);
      expect(recommendation.scoreBreakdown.budget).toBeLessThanOrEqual(25);
      expect(recommendation.scoreBreakdown.time).toBeLessThanOrEqual(25);
      expect(recommendation.estimatedCost.lowTotal.amount).toBeLessThanOrEqual(
        recommendation.estimatedCost.highTotal.amount,
      );
    }
  });

  it("builds a budget-aware plan that validates", () => {
    const plan = generateMockPlan(request, "Yercaud");
    expect(() => tripPlanSchema.parse(plan)).not.toThrow();
    expect(plan.days).toHaveLength(4);
    expect(plan.facts.days).toBe(4);
    expect(plan.budget.status).toBe("within");
    expect(plan.budget.totalGroup.amount).toBeLessThanOrEqual(10000);
    expect(plan.budget.style).toBe("Budget-friendly");
    expect(plan.days[0].items.length).toBeGreaterThan(3);
    expect(plan.map.pins.length).toBeGreaterThan(0);
  });

  it("applies a rain what-if and keeps valid content", () => {
    const plan = generateMockPlan(request, "Yercaud");
    const updated = generateMockWhatIf(plan, "It rains on Day 2");
    expect(() => tripPlanContentSchema.parse(updated.plan)).not.toThrow();
    expect(updated.plan.days[1].title).toContain("Rainy-day");
    expect(updated.plan.days[1].items[0].lat).toBeNull();
    expect(updated.changed).toContain("d2-morning");
    expect(updated.changed).toContain("d2-afternoon");
  });
});

describe("Gemini structured output conversion", () => {
  it("converts the plan schema to JSON Schema and keeps nullability", () => {
    const planSchema = toGeminiResponseSchema(tripPlanContentSchema);
    expect(planSchema.$schema).toBeUndefined();
    expect(planSchema.type).toBe("object");
    expect(Array.isArray(planSchema.required)).toBe(true);

    const destination = planSchema.properties as Record<string, { properties?: Record<string, unknown> }>;
    expect(destination.destination?.properties?.lat).toEqual({ type: ["number", "null"] });
    expect(() => toGeminiResponseSchema(discoverContentSchema)).not.toThrow();
  });
});
