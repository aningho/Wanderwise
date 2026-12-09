import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Live, opt-in smoke test of the enrichment pipeline.
 *
 * Skipped unless LIVE_PROBE=1. It makes real Tavily calls and at most ONE real
 * Gemini call (the combined enrichment), because the product's free tier is tiny.
 *
 *   LIVE_PROBE=1 npx vitest run tests/live-enrichment.test.ts
 */
describe("live enrichment probe", () => {
  it(
    "returns three populated sections and a non-zero budget",
    async () => {
      if (process.env.LIVE_PROBE !== "1") return;

      const env = readFileSync(resolve(process.cwd(), ".env.local"), "utf8");
      for (const line of env.split(/\r?\n/)) {
        const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
        if (match && !process.env[match[1]]) process.env[match[1]] = match[2];
      }

      const { runCombinedEnrichment } = await import("@/lib/ai/enrichment");
      const { computeBudget } = await import("@/lib/budget/compute");
      const { getTripTargets } = await import("@/lib/ai/trip-targets");

      const started = Date.now();
      const result = await runCombinedEnrichment({
        destination: "Jaipur",
        from: "Mumbai",
        days: 3,
        people: 2,
        budget: 20000,
        budgetMode: "total",
        startDate: "2027-01-10",
        endDate: "2027-01-12",
        travelType: "Round Trip",
        travelModes: ["Train"],
        accommodation: ["Hotel"],
        foodPreference: "Veg",
        pace: "Balanced",
        foodNames: ["Rawat Mishthan Bhandar", "Laxmi Mishthan Bhandar"],
      });

      const ms = Date.now() - started;
      console.log("MS", ms, "degraded", result.degraded, "fallback", result.fallback);
      console.log(
        "hotels",
        result.data.hotels.status,
        result.data.hotels.items.length,
        JSON.stringify(result.data.hotels.items[0] ?? null).slice(0, 220),
      );
      console.log(
        "transport",
        result.data.transport.status,
        result.data.transport.items.length,
        JSON.stringify(result.data.transport.items[0] ?? null).slice(0, 200),
      );
      console.log(
        "food",
        result.data.food.status,
        result.data.food.items.length,
        JSON.stringify(result.data.food.items[0] ?? null).slice(0, 200),
      );
      console.log("telemetry", JSON.stringify(result.telemetry));

      // A degraded answer must not be an empty one.
      expect(result.data.usable).toBe(true);
      expect(result.telemetry.geminiCalls).toBeLessThanOrEqual(1);

      const request = {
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
      const computation = computeBudget({
        request,
        targets: getTripTargets(request),
      });
      console.log("budget total", computation.estimatedTotal, "target", computation.totalBudget);
      expect(computation.totalBudget).toBe(20000);
      expect(computation.estimatedTotal).toBeGreaterThan(0);
    },
    180_000,
  );
});
