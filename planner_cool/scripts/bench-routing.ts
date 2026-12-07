import { performance } from "node:perf_hooks";

import { routingConfig } from "../lib/routing/config";
import { buildTravelMatrix } from "../lib/routing/matrix";
import { optimiseRoutes, type OptimiseDayInput } from "../lib/routing/optimizer";
import type { RoutingPlace, TravelMatrix } from "../lib/routing/types";

function seeded(seed: number): () => number {
  let value = seed;
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296;
    return value / 4294967296;
  };
}

function syntheticMatrix(n: number, seed: number): TravelMatrix {
  const random = seeded(seed);
  const ids = Array.from({ length: n }, (_, index) => `p${index}`);
  const coordinates = Array.from({ length: n }, () => ({
    lat: 20 + random() * 0.4,
    lng: 70 + random() * 0.4,
  }));
  const seconds = Array.from({ length: n }, (_, row) =>
    Array.from({ length: n }, (_, column) =>
      row === column ? 0 : Math.round(180 + random() * 2400),
    ),
  );
  return buildTravelMatrix({
    ids,
    coordinates,
    seconds,
    config: { ...routingConfig(), timeFactor: 1.35, hopBufferMin: 5 },
  });
}

function syntheticPlaces(n: number, seed: number): RoutingPlace[] {
  const random = seeded(seed + 1);
  return Array.from({ length: n }, (_, index) => ({
    id: `p${index}`,
    name: `Place ${index}`,
    lat: 20 + random() * 0.4,
    lng: 70 + random() * 0.4,
    score: 1 - index / (n + 4),
    visitMinutes: 60 + Math.round(random() * 60),
  }));
}

function dayInputs(count: number, n: number): OptimiseDayInput[] {
  const quota = Math.ceil(n / count);
  return Array.from({ length: count }, (_, index) => ({
    dayIndex: index,
    quota,
    availableMinutes: 13 * 60 - 210 - 30,
    startMinutes: 8 * 60 + 30,
    availability: "full" as const,
  }));
}

const sizes = [8, 16, 24];
const dayCounts = [2, 4, 6];
const config = { ...routingConfig(), optimizerBudgetMs: 1000, maxPasses: 60 };
const rows: string[] = [];
let worst = 0;

for (const n of sizes) {
  for (const days of dayCounts) {
    const matrix = syntheticMatrix(n, n * 31 + days);
    const places = syntheticPlaces(n, n * 17 + days);

    const startedAt = performance.now();
    const result = optimiseRoutes({
      places,
      matrix,
      days: dayInputs(days, n),
      config,
    });
    const elapsed = performance.now() - startedAt;
    worst = Math.max(worst, elapsed);

    const travel = result.days.reduce((sum, day) => sum + day.travelMinutes, 0);
    const stops = result.days.reduce((sum, day) => sum + day.stops.length, 0);
    rows.push(
      `n=${String(n).padStart(2)} days=${days}  optimiser=${elapsed.toFixed(1).padStart(6)} ms  stops=${String(stops).padStart(2)}  travelTotal=${String(travel).padStart(4)} min`,
    );
  }
}

console.log("WanderWise routing optimiser benchmark (synthetic matrices)");
console.log(rows.join("\n"));
console.log("");
console.log(`worst case: ${worst.toFixed(1)} ms (target: under 250 ms for n=24, 6 days)`);

if (worst > 250) {
  console.log("RESULT: over the 250 ms target");
  process.exitCode = 1;
} else {
  console.log("RESULT: within the 250 ms target");
}
