import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, it } from "vitest";

/**
 * A live, opt-in probe: real Places, real Gemini, real OSRM.
 *
 * Skipped unless LIVE_PROBE=1, because it spends real quota. Run with:
 *   LIVE_PROBE=1 npx vitest run tests/live-probe.test.ts
 */
describe("live plan probe", () => {
  it(
    "creates one real plan and reports what was spent",
    async () => {
      if (process.env.LIVE_PROBE !== "1") return;

      const envPath = resolve(process.cwd(), ".env.local");
      const env = readFileSync(envPath, "utf8");
      for (const line of env.split(/\r?\n/)) {
        const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
        if (match && !process.env[match[1]]) process.env[match[1]] = match[2];
      }

      const { POST } = await import("@/app/api/plan/route");
      const started = Date.now();
      const response = await POST(
        new Request("http://localhost/api/plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            request: {
              from: "Mumbai",
              to: "Jaipur",
              days: 3,
              people: 2,
              pace: "Balanced",
              interests: ["History", "Food"],
              budget: 40000,
              budgetMode: "total",
              startDate: "2027-01-10",
            },
            destination: { name: "Jaipur", region: "Rajasthan", country: "India" },
          }),
        }),
      );
      const payload = await response.json();
      console.log("status", response.status, "ms", Date.now() - started);
      console.log("meta", JSON.stringify(payload.meta));
      console.log(
        "degraded",
        payload.plan?.degraded,
        "placesUsed",
        payload.plan?.placesRequestsUsed,
        "fallback",
        payload.plan?.placesFallback,
      );
      for (const day of payload.plan?.days ?? []) {
        const attractions = day.items.filter((item: { type: string }) => item.type === "attraction");
        const travel = day.items.filter((item: { type: string }) => item.type === "travel");
        console.log(
          `day ${day.day}: "${day.title}" stops=${attractions.length} travel=${travel.length}`,
        );
        for (const stop of attractions.slice(0, 2)) {
          console.log(
            `   ${stop.startTime}-${stop.endTime} ${stop.place}: ${String(stop.description ?? "").slice(0, 90)}`,
          );
        }
      }
      if (payload.error) console.log("ERROR", payload.error);
    },
    240_000,
  );

  it(
    "fills all three enrichment sections with one call",
    async () => {
      if (process.env.LIVE_PROBE !== "1") return;

      const envPath = resolve(process.cwd(), ".env.local");
      const env = readFileSync(envPath, "utf8");
      for (const line of env.split(/\r?\n/)) {
        const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
        if (match && !process.env[match[1]]) process.env[match[1]] = match[2];
      }

      const { runCombinedEnrichment } = await import("@/lib/ai/enrichment");
      const started = Date.now();
      const result = await runCombinedEnrichment({
        destination: "Jaipur",
        from: "Mumbai",
        days: 3,
        people: 2,
        startDate: "2027-01-10",
        endDate: "2027-01-12",
        travelType: "Round Trip",
        accommodation: ["Hotel"],
        foodPreference: "Veg",
        pace: "Balanced",
      });

      console.log(
        "enrich ms",
        Date.now() - started,
        "degraded",
        result.degraded,
        "sources",
        result.sources.length,
      );
      console.log(
        "hotels",
        result.data?.hotels.options.length ?? 0,
        "transport",
        result.data?.transport.options.length ?? 0,
        "food days",
        result.data?.food.days.length ?? 0,
      );
      for (const option of result.data?.hotels.options.slice(0, 2) ?? []) {
        console.log(`   hotel ${option.tier}: ${option.name} status=${option.priceStatus}`);
      }
    },
    240_000,
  );
});
