import { describe, expect, it } from "vitest";

import { availableMinutesFor, openingWindowFor, parseClock, routingConfig, visitMinutesFor } from "@/lib/routing/config";
import { haversineKm, medianPoint } from "@/lib/routing/geo";
import {
  buildTravelMatrix,
  estimateMinutes,
  matrixFromStored,
  sliceMatrix,
  storedMatrixFrom,
} from "@/lib/routing/matrix";

const config = { ...routingConfig(), timeFactor: 1.35, hopBufferMin: 5 };

describe("haversine", () => {
  it("measures a known distance", () => {
    const jaipur = { lat: 26.9124, lng: 75.7873 };
    const delhi = { lat: 28.6139, lng: 77.209 };
    expect(haversineKm(jaipur, delhi)).toBeGreaterThan(230);
    expect(haversineKm(jaipur, delhi)).toBeLessThan(250);
  });

  it("is zero for the same point", () => {
    expect(haversineKm({ lat: 10, lng: 20 }, { lat: 10, lng: 20 })).toBe(0);
  });

  it("computes the median point", () => {
    const median = medianPoint([
      { lat: 10, lng: 100 },
      { lat: 12, lng: 102 },
      { lat: 14, lng: 104 },
    ]);
    expect(median).toEqual({ lat: 12, lng: 102 });
    expect(medianPoint([])).toBeNull();
  });
});

describe("matrix post-processing", () => {
  const ids = ["a", "b", "c"];
  const coordinates = [
    { lat: 26.9, lng: 75.8 },
    { lat: 26.91, lng: 75.81 },
    { lat: 26.95, lng: 75.9 },
  ];

  it("converts seconds to minutes with factor and buffer, and zeroes the diagonal", () => {
    const matrix = buildTravelMatrix({
      ids,
      coordinates,
      seconds: [
        [0, 600, 1200],
        [660, 0, 900],
        [1300, 960, 0],
      ],
      config,
    });

    expect(matrix.t[0]).toBe(0);
    expect(matrix.t[1]).toBe(Math.ceil(10 * 1.35) + 5);
    expect(matrix.t[2]).toBe(Math.ceil(20 * 1.35) + 5);
    expect(matrix.t[3]).toBe(Math.ceil(11 * 1.35) + 5);
    expect(matrix.source).toBe("osrm");
    expect(matrix.estimatedCells).toBe(0);
  });

  it("keeps the matrix asymmetric", () => {
    const matrix = buildTravelMatrix({
      ids,
      coordinates,
      seconds: [
        [0, 600, 600],
        [1200, 0, 600],
        [600, 600, 0],
      ],
      config,
    });
    expect(matrix.t[1]).not.toBe(matrix.t[3]);
    expect(matrix.s[1]).toBe(matrix.s[3]);
    expect(matrix.s[1]).toBeCloseTo((matrix.t[1] + matrix.t[3]) / 2, 5);
  });

  it("replaces null and negative cells with estimates and flags them", () => {
    const matrix = buildTravelMatrix({
      ids,
      coordinates,
      seconds: [
        [0, null, 600],
        [-5, 0, 600],
        [600, 600, 0],
      ],
      config,
    });
    expect(matrix.source).toBe("mixed");
    expect(matrix.estimatedCells).toBe(2);
    expect(matrix.t[1]).toBe(estimateMinutes(coordinates[0], coordinates[1], config));
    expect(matrix.t[3]).toBe(estimateMinutes(coordinates[1], coordinates[0], config));
  });

  it("falls back to the full estimate matrix for an invalid shape", () => {
    const matrix = buildTravelMatrix({
      ids,
      coordinates,
      seconds: [[0, 600]],
      config,
    });
    expect(matrix.source).toBe("estimate");
    expect(matrix.size).toBe(3);
    expect(matrix.t[0]).toBe(0);
  });

  it("falls back when the matrix is missing entirely", () => {
    const matrix = buildTravelMatrix({ ids, coordinates, seconds: null, config });
    expect(matrix.source).toBe("estimate");
    expect(matrix.t[1]).toBeGreaterThan(0);
    expect(matrix.t[1]).toBe(matrix.t[3]);
  });

  it("round-trips through the stored plan matrix", () => {
    const matrix = buildTravelMatrix({
      ids,
      coordinates,
      seconds: [
        [0, 600, 1200],
        [660, 0, 900],
        [1300, 960, 0],
      ],
      config,
    });
    const stored = storedMatrixFrom(matrix);
    expect(stored.ids).toEqual(ids);
    expect(stored.minutes[0][1]).toBe(Math.round(matrix.t[1]));
    const restored = matrixFromStored({ stored, source: matrix.source, timeFactor: 1.35 });
    expect(restored.source).toBe("osrm");
    expect(restored.t[1]).toBe(Math.round(matrix.t[1]));
  });

  it("slices a matrix down to the kept places", () => {
    const matrix = buildTravelMatrix({
      ids,
      coordinates,
      seconds: [
        [0, 600, 1200],
        [660, 0, 900],
        [1300, 960, 0],
      ],
      config,
    });
    const sliced = sliceMatrix(matrix, [2, 0]);
    expect(sliced.ids).toEqual(["c", "a"]);
    expect(sliced.t[1]).toBe(matrix.t[6]);
    expect(sliced.t[2]).toBe(matrix.t[2]);
  });
});

describe("visit and day capacity", () => {
  it("maps name keywords and types to visit minutes", () => {
    expect(visitMinutesFor({ name: "Amber Fort", primaryType: "historical_landmark" })).toBe(120);
    expect(visitMinutesFor({ name: "City Museum", primaryType: null })).toBe(90);
    expect(visitMinutesFor({ name: "Birla Mandir Temple", primaryType: null })).toBe(45);
    expect(visitMinutesFor({ name: "Something Else", primaryType: null })).toBe(75);
    expect(visitMinutesFor({ name: "Sunrise point", primaryType: null, extraKind: "sunrise" })).toBe(45);
  });

  it("subtracts meals and rest from the pace window", () => {
    const balanced = availableMinutesFor({ pace: "Balanced", availability: "full" });
    expect(balanced).toBe(13 * 60 - 210 - 30);
    const relaxed = availableMinutesFor({ pace: "Relaxed", availability: "full" });
    expect(relaxed).toBe(11.5 * 60 - 210 - 60);
    const packed = availableMinutesFor({ pace: "Packed", availability: "full" });
    expect(packed).toBe(15 * 60 - 210);
  });

  it("shortens an arrival or departure day", () => {
    const full = availableMinutesFor({ pace: "Balanced", availability: "full" });
    const arrival = availableMinutesFor({
      pace: "Balanced",
      availability: "arrival",
      arrivalMinutes: 11 * 60,
    });
    expect(arrival).toBeLessThan(full);
    const departure = availableMinutesFor({
      pace: "Balanced",
      availability: "departure",
      departureMinutes: 16 * 60,
    });
    expect(departure).toBeLessThan(full);
  });
});

describe("opening hours", () => {
  it("parses a clock value", () => {
    expect(parseClock("9:30 AM")).toBe(9 * 60 + 30);
    expect(parseClock("9:30 PM")).toBe(21 * 60 + 30);
    expect(parseClock("14:05")).toBe(14 * 60 + 5);
    expect(parseClock("nonsense")).toBeNull();
  });

  it("reads the widest open window from weekday descriptions", () => {
    const window = openingWindowFor([
      "Monday: 9:00 AM – 5:00 PM",
      "Tuesday: 9:00 AM – 8:00 PM",
      "Wednesday: Closed",
    ]);
    expect(window.opensAt).toBe(9 * 60);
    expect(window.closesAt).toBe(20 * 60);
  });

  it("treats closed days as unknown", () => {
    expect(openingWindowFor(["Monday: Closed"])).toEqual({ opensAt: null, closesAt: null });
    expect(openingWindowFor(undefined)).toEqual({ opensAt: null, closesAt: null });
  });
});
