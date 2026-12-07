import { describe, expect, it } from "vitest";

import { routingConfig } from "@/lib/routing/config";
import { buildTravelMatrix } from "@/lib/routing/matrix";
import { bestOpenOrder, bruteForceBestOrder, routeCost } from "@/lib/routing/order";
import { optimiseRoutes, type OptimiseDayInput } from "@/lib/routing/optimizer";
import type { RoutingPlace, TravelMatrix } from "@/lib/routing/types";

function seeded(seed: number): () => number {
  let value = seed;
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296;
    return value / 4294967296;
  };
}

function asymmetricMatrix(n: number, seed = 7): TravelMatrix {
  const random = seeded(seed);
  const ids = Array.from({ length: n }, (_, index) => `p${index}`);
  const coordinates = ids.map(() => ({ lat: 20 + random() * 0.1, lng: 70 + random() * 0.1 }));
  const seconds = Array.from({ length: n }, (_, row) =>
    Array.from({ length: n }, (_, column) =>
      row === column ? 0 : Math.round(120 + random() * 1800),
    ),
  );
  const config = { ...routingConfig(), timeFactor: 1, hopBufferMin: 0 };
  return buildTravelMatrix({ ids, coordinates, seconds, config });
}

function matrixFromMinutes(minutes: number[][]): TravelMatrix {
  const n = minutes.length;
  const t = new Float32Array(n * n);
  const s = new Float32Array(n * n);
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      t[i * n + j] = minutes[i][j];
      s[i * n + j] = (minutes[i][j] + minutes[j][i]) / 2;
    }
  }
  return {
    ids: Array.from({ length: n }, (_, index) => `p${index}`),
    size: n,
    t,
    s,
    source: "osrm",
    estimatedCells: 0,
    timeFactor: 1,
  };
}

function place(id: string, lat: number, lng: number, overrides: Partial<RoutingPlace> = {}): RoutingPlace {
  return {
    id,
    name: `Place ${id}`,
    lat,
    lng,
    score: 0.5,
    visitMinutes: 30,
    ...overrides,
  };
}

describe("ordering", () => {
  it("matches brute force on random asymmetric matrices", () => {
    for (let n = 1; n <= 7; n += 1) {
      for (let seed = 1; seed <= 5; seed += 1) {
        const matrix = asymmetricMatrix(n, seed * 13 + n);
        const stops = Array.from({ length: n }, (_, index) => index);
        const exact = bestOpenOrder({ matrix, stops });
        const brute = bruteForceBestOrder({ matrix, stops });
        expect(exact.cost).toBeCloseTo(brute.cost, 4);
        expect(routeCost(matrix, exact.order)).toBeCloseTo(brute.cost, 4);
      }
    }
  });

  it("respects a first pin and a last pin", () => {
    const matrix = asymmetricMatrix(5, 3);
    const result = bestOpenOrder({
      matrix,
      stops: [0, 1, 2, 3, 4],
      pins: [null, "last", null, "first", null],
    });
    expect(result.order[0]).toBe(3);
    expect(result.order[result.order.length - 1]).toBe(1);
    expect(result.order).toHaveLength(5);
  });

  it("keeps every stop exactly once", () => {
    const matrix = asymmetricMatrix(9, 11);
    const stops = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    const result = bestOpenOrder({ matrix, stops });
    expect([...result.order].sort((a, b) => a - b)).toEqual(stops);
  });
});

describe("optimiser", () => {
  it("puts two clear clusters on their own days", () => {
    const near = matrixFromMinutes(
      Array.from({ length: 6 }, (_, row) =>
        Array.from({ length: 6 }, (_, column) => {
          if (row === column) return 0;
          const sameCluster =
            (row < 3 && column < 3) || (row >= 3 && column >= 3);
          return sameCluster ? 5 : 120;
        }),
      ),
    );
    const places = [
      place("a", 0, 0, { score: 0.9 }),
      place("b", 0, 0.01, { score: 0.8 }),
      place("c", 0, 0.02, { score: 0.7 }),
      place("d", 10, 10, { score: 0.85 }),
      place("e", 10, 10.01, { score: 0.75 }),
      place("f", 10, 10.02, { score: 0.65 }),
    ];
    const days: OptimiseDayInput[] = [
      { dayIndex: 0, quota: 3, availableMinutes: 600, startMinutes: 540, availability: "full" },
      { dayIndex: 1, quota: 3, availableMinutes: 600, startMinutes: 540, availability: "full" },
    ];

    const result = optimiseRoutes({ places, matrix: near, days, config: routingConfig() });
    const idsFor = (index: number) => new Set(result.days[index].stops.map((stop) => stop.id));
    const first = idsFor(0);
    const second = idsFor(1);
    const clusterA = ["a", "b", "c"].every((id) => (first.has(id) && !second.has(id)) || (second.has(id) && !first.has(id)));
    const clusterB = ["d", "e", "f"].every((id) => (first.has(id) && !second.has(id)) || (second.has(id) && !first.has(id)));
    const sameGroup = ["a", "b", "c"].every((id) => first.has(id)) || ["a", "b", "c"].every((id) => second.has(id));
    expect(clusterA && clusterB && sameGroup).toBe(true);
  });

  it("respects per-day quotas", () => {
    const matrix = asymmetricMatrix(6, 21);
    const places = Array.from({ length: 6 }, (_, index) => place(`p${index}`, 0, index * 0.01));
    const days: OptimiseDayInput[] = [
      { dayIndex: 0, quota: 2, availableMinutes: 600, startMinutes: 540, availability: "full" },
      { dayIndex: 1, quota: 4, availableMinutes: 600, startMinutes: 540, availability: "full" },
    ];
    const result = optimiseRoutes({ places, matrix, days, config: routingConfig() });
    expect(result.days[0].stops).toHaveLength(2);
    expect(result.days[1].stops).toHaveLength(4);
  });

  it("improves a deliberately bad starting split", () => {
    const matrix = matrixFromMinutes(
      Array.from({ length: 4 }, (_, row) =>
        Array.from({ length: 4 }, (_, column) => {
          if (row === column) return 0;
          const sameSide = row < 2 === column < 2;
          return sameSide ? 2 : 100;
        }),
      ),
    );
    const places = [
      place("a", 0, 0, { score: 0.9 }),
      place("b", 0, 0.001, { score: 0.6 }),
      place("c", 5, 5, { score: 0.8 }),
      place("d", 5, 5.001, { score: 0.5 }),
    ];
    const days: OptimiseDayInput[] = [
      { dayIndex: 0, quota: 2, availableMinutes: 600, startMinutes: 540, availability: "full" },
      { dayIndex: 1, quota: 2, availableMinutes: 600, startMinutes: 540, availability: "full" },
    ];
    const result = optimiseRoutes({ places, matrix, days, config: routingConfig() });
    const day0 = new Set(result.days[0].stops.map((stop) => stop.id));
    const day1 = new Set(result.days[1].stops.map((stop) => stop.id));
    const grouped = (day0.has("a") && day0.has("b")) || (day1.has("a") && day1.has("b"));
    expect(grouped).toBe(true);
    expect(result.days[0].travelMinutes + result.days[1].travelMinutes).toBeLessThan(20);
  });

  it("pushes the best place to the earliest day", () => {
    const matrix = asymmetricMatrix(4, 5);
    const places = [
      place("a", 0, 0, { score: 1 }),
      place("b", 0, 0.01, { score: 0.2 }),
      place("c", 0, 0.02, { score: 0.3 }),
      place("d", 0, 0.03, { score: 0.4 }),
    ];
    const days: OptimiseDayInput[] = [
      { dayIndex: 0, quota: 2, availableMinutes: 600, startMinutes: 540, availability: "full" },
      { dayIndex: 1, quota: 2, availableMinutes: 600, startMinutes: 540, availability: "full" },
    ];
    const result = optimiseRoutes({ places, matrix, days, config: routingConfig() });
    const dayOfA = result.days.findIndex((day) => day.stops.some((stop) => stop.id === "a"));
    expect(dayOfA).toBe(0);
  });

  it("stops at the time budget", () => {
    const matrix = asymmetricMatrix(20, 9);
    const places = Array.from({ length: 20 }, (_, index) =>
      place(`p${index}`, 0, index * 0.001, { score: 1 - index / 40 }),
    );
    const days: OptimiseDayInput[] = Array.from({ length: 5 }, (_, index) => ({
      dayIndex: index,
      quota: 4,
      availableMinutes: 600,
      startMinutes: 540,
      availability: "full" as const,
    }));
    const result = optimiseRoutes({
      places,
      matrix,
      days,
      config: { ...routingConfig(), optimizerBudgetMs: 20 },
    });
    expect(result.optMs).toBeLessThan(1500);
  });
});

describe("time check", () => {
  it("drops the lowest-score place from an overfull day, never the rank-1 or a pinned stop", () => {
    const matrix = asymmetricMatrix(5, 2);
    const places = [
      place("best", 0, 0, { score: 1, visitMinutes: 200 }),
      place("sunset", 0, 0.01, { score: 0.9, visitMinutes: 200, pin: "last" }),
      place("weak", 0, 0.02, { score: 0.2, visitMinutes: 200 }),
      place("mid", 0, 0.03, { score: 0.6, visitMinutes: 200 }),
      place("low", 0, 0.04, { score: 0.3, visitMinutes: 200 }),
    ];
    const days: OptimiseDayInput[] = [
      { dayIndex: 0, quota: 5, availableMinutes: 450, startMinutes: 540, availability: "full" },
    ];
    const result = optimiseRoutes({ places, matrix, days, config: routingConfig() });
    const kept = new Set(result.days[0].stops.map((stop) => stop.id));
    expect(kept.has("best")).toBe(true);
    expect(kept.has("sunset")).toBe(true);
    expect(kept.has("weak")).toBe(false);
    expect(result.dropped.map((dropped) => dropped.id)).toContain("weak");
    expect(result.days[0].visitMinutes + result.days[0].travelMinutes).toBeLessThanOrEqual(450);
  });
});

describe("opening hours", () => {
  it("moves an early-closing place earlier when that is possible", () => {
    const matrix = matrixFromMinutes([
      [0, 10, 10],
      [10, 0, 10],
      [10, 10, 0],
    ]);
    const places = [
      { ...place("open", 0, 0), visitMinutes: 60 },
      { ...place("museum", 0, 0.01), visitMinutes: 60, opensAt: 9 * 60, closesAt: 11 * 60 },
      { ...place("garden", 0, 0.02), visitMinutes: 60 },
    ];
    const days: OptimiseDayInput[] = [
      { dayIndex: 0, quota: 3, availableMinutes: 900, startMinutes: 9 * 60, availability: "full" },
    ];
    const result = optimiseRoutes({ places, matrix, days, config: routingConfig() });
    const order = result.days[0].stops.map((stop) => stop.id);
    expect(order.indexOf("museum")).toBeLessThan(2);
    expect(result.days[0].stops.every((stop) => !stop.hoursConflict)).toBe(true);
  });
});
