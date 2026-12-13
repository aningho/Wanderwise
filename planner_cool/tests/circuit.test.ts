import { describe, expect, it } from "vitest";

import { buildCityDays } from "@/lib/circuit/plan";
import { ensureAirportHub, optimizeCircuit, permutations } from "@/lib/circuit/optimize";
import type { CircuitCity } from "@/lib/circuit/types";
import type { IntercityLegInput } from "@/lib/transport/types";

function city(
  name: string,
  lat: number,
  lng: number,
  nights = 2,
): CircuitCity {
  return {
    name,
    nights,
    role: "hub",
    whyThisMix: "",
    famousAnchors: [],
    gemThemes: ["", ""],
    countryIso2: "FR",
    lat,
    lng,
  };
}

const paris = city("Paris", 48.8566, 2.3522, 4);
const lyon = city("Lyon", 45.764, 4.8357, 2);
const nice = city("Nice", 43.7102, 7.262, 2);

const options = {
  allowOpenJaw: true,
  bestOrder: true,
  maxAirportKm: 70,
  openJawPenaltyMinutes: 90,
  region: "WE" as const,
  countryIso2: "FR",
};

describe("circuit optimiser", () => {
  it("generates permutations", () => {
    expect(permutations([1, 2, 3])).toHaveLength(6);
    expect(permutations(["a"])).toEqual([["a"]]);
  });

  it("starts and ends at airport cities with an open jaw", () => {
    const result = optimizeCircuit([paris, lyon, nice], options);
    expect(result.arrival).not.toBe(result.departure);
    expect(result.openJaw).toBe(true);
    expect(result.legs).toHaveLength(2);
    expect(result.order.map((item) => item.name)).toHaveLength(3);
    expect(result.arrival).toBe(result.order[0].name);
    expect(result.departure).toBe(result.order[result.order.length - 1].name);
    expect(result.order.every((item) => item.airport)).toBe(true);
    expect(result.totalIntercityMinutes).toBeGreaterThan(0);
  });

  it("returns to the arrival city when open jaw is not allowed", () => {
    const result = optimizeCircuit([paris, lyon, nice], {
      ...options,
      allowOpenJaw: false,
    });
    expect(result.arrival).toBe(result.departure);
    expect(result.openJaw).toBe(false);
    expect(result.legs).toHaveLength(3);
    expect(result.legs[result.legs.length - 1]?.to).toBe(result.arrival);
  });

  it("respects a fixed stop order", () => {
    const result = optimizeCircuit([lyon, paris, nice], {
      ...options,
      bestOrder: false,
    });
    expect(result.order.map((item) => item.name)).toEqual(["Lyon", "Paris", "Nice"]);
  });

  it("adds a hub when no city has an international airport", () => {
    const givernyA = city("Remote A", 46.5, 2.5, 3);
    const givernyB = city("Remote B", 46.51, 2.51, 3);
    expect(givernyA.airport).toBeUndefined();
    const hub = ensureAirportHub([givernyA, givernyB], 70);
    expect(hub.length).toBe(3);
    expect(hub[0]?.airport).toBeTruthy();
    expect(hub.reduce((sum, item) => sum + item.nights, 0)).toBe(6);
  });

  it("uses real durations to override estimated ones", () => {
    const overrides = new Map<string, number>();
    const base = optimizeCircuit([paris, lyon, nice], options);
    for (let index = 0; index + 1 < base.order.length; index += 1) {
      overrides.set(`${base.order[index].name}>${base.order[index + 1].name}`, 30);
    }
    const updated = optimizeCircuit([paris, lyon, nice], {
      ...options,
      durationOverrides: overrides,
    });
    expect(updated.totalIntercityMinutes).toBeGreaterThanOrEqual(60);
  });
});

describe("circuit capacity", () => {
  it("reduces the transfer day and keeps the departure day shorter", () => {
    const days = buildCityDays([paris, lyon, nice], 9, "Balanced");
    expect(days).toHaveLength(9);
    const transfer = days.find((day) => day.city.name === "Lyon" && day.transfer);
    expect(transfer?.capacity).toBe(1);
    expect(days[0]?.availability).toBe("arrival");
    expect(days[0]?.capacity).toBe(2);
    expect(days[days.length - 1]?.availability).toBe("departure");
    expect(days[days.length - 1]?.capacity).toBe(2);
  });
});

describe("circuit leg inputs", () => {
  it("include the airport codes when known", () => {
    const result = optimizeCircuit([paris, lyon, nice], options);
    const legs: IntercityLegInput[] = result.legs;
    expect(legs.every((leg) => leg.fromCoords && leg.toCoords)).toBe(true);
    expect(legs.some((leg) => leg.fromAirport)).toBe(true);
  });
});
