import { describe, expect, it } from "vitest";

import {
  eligibleModes,
  estimateOptions,
  railSpeedFor,
  coachSpeedFor,
} from "@/lib/transport/estimator";
import { googleFlightsUrl, googleMapsUrl, rome2rioUrl } from "@/lib/transport/links";
import { rankOptions } from "@/lib/transport/orchestrator";
import { operatorLinks } from "@/lib/transport/operators";
import type { IntercityLegInput, TransportOption } from "@/lib/transport/types";

function leg(overrides: Partial<IntercityLegInput> = {}): IntercityLegInput {
  return {
    from: "Paris",
    to: "Lyon",
    fromCoords: { lat: 48.8566, lng: 2.3522 },
    toCoords: { lat: 45.764, lng: 4.8357 },
    region: "WE",
    fromCountryIso2: "FR",
    toCountryIso2: "FR",
    ...overrides,
  };
}

describe("intercity estimator", () => {
  it("uses the documented mode eligibility thresholds", () => {
    expect(eligibleModes(50)).toEqual(["train", "coach", "drive"]);
    expect(eligibleModes(200)).toEqual(["train", "coach", "drive"]);
    expect(eligibleModes(500)).toEqual(["train", "coach", "drive", "flight"]);
    expect(eligibleModes(900)).toEqual(["train", "coach", "flight"]);
    expect(eligibleModes(2_000)).toEqual(["flight"]);
  });

  it("keeps rail speeds inside the editable bounds", () => {
    for (const region of ["WE", "EE", "SEA", "EA", "AF"] as const) {
      expect(railSpeedFor(100, region)).toBeGreaterThanOrEqual(60);
      expect(railSpeedFor(2_000, region)).toBeLessThanOrEqual(160);
      expect(coachSpeedFor(region)).toBeGreaterThanOrEqual(50);
      expect(coachSpeedFor(region)).toBeLessThanOrEqual(70);
    }
  });

  it("returns range estimates with a minimum fare floor", () => {
    const { distanceKm, options } = estimateOptions(leg(), 100);
    expect(distanceKm).toBeGreaterThan(350);
    const train = options.find((option) => option.mode === "train");
    expect(train?.fareStatus).toBe("estimate");
    expect(train?.source).toBe("estimator");
    expect(train?.fare?.minInr).toBeGreaterThan(0);
    expect(train?.fare?.maxInr).toBeGreaterThan(train?.fare?.minInr ?? 0);
    expect(train?.fare?.currency).toBe("USD");
    expect(options.every((option) => option.checkedAt)).toBe(true);
  });

  it("offers a flight over 400 km without inventing a price", () => {
    const { options } = estimateOptions(leg({ to: "Nice", toCoords: { lat: 43.7102, lng: 7.262 } }), 100);
    const flight = options.find((option) => option.mode === "flight");
    expect(flight?.fareStatus).toBe("na");
    expect(flight?.fare).toBeUndefined();
    expect(flight?.links.flights).toContain("google.com/travel/flights");
  });

  it("offers only a flight for very long legs", () => {
    const { options } = estimateOptions(
      leg({
        from: "Paris",
        to: "Bangkok",
        fromCoords: { lat: 48.8566, lng: 2.3522 },
        toCoords: { lat: 13.7563, lng: 100.5018 },
        region: "SEA",
      }),
      100,
    );
    expect(options.map((option) => option.mode)).toEqual(["flight"]);
  });

  it("still returns links when the USD rate is unavailable", () => {
    const { options } = estimateOptions(leg(), 0);
    expect(options.length).toBeGreaterThan(0);
    expect(options.every((option) => option.fareStatus === "na")).toBe(true);
    expect(options[0]?.links.googleMaps).toContain("api=1");
  });
});

describe("transport links", () => {
  it("builds encoded Google Maps and Rome2Rio links", () => {
    const maps = googleMapsUrl("Paris", "Lyon");
    expect(maps).toContain("origin=Paris");
    expect(maps).toContain("destination=Lyon");
    expect(maps).toContain("travelmode=transit");
    expect(maps).toContain("api=1");

    expect(rome2rioUrl("Paris", "Lyon")).toBe("https://www.rome2rio.com/map/Paris/Lyon");
    expect(rome2rioUrl("São Paulo", "Rio")).toBe("https://www.rome2rio.com/");
    expect(googleFlightsUrl({ from: "Paris", to: "Nice", fromIata: "CDG", toIata: "NCE", date: "2026-12-16" })).toContain(
      "Flights%20from%20CDG%20to%20NCE%20on%202026-12-16",
    );
  });

  it("lists only official operator homepages", () => {
    expect(operatorLinks("FR", "FR")).toContain("https://www.sncf-connect.com/");
    expect(operatorLinks("FR", "GB")).toContain("https://www.eurostar.com/");
    expect(operatorLinks("ZZ", "ZZ")).toEqual(["https://www.flixbus.com/"]);
  });
});

describe("option ranking", () => {
  it("keeps at most three options and prefers a balance of time and price", () => {
    const base: Omit<TransportOption, "mode"> = {
      durationMinutes: 100,
      fareStatus: "estimate",
      source: "estimator",
      fare: { minInr: 1_000, maxInr: 2_000 },
      links: { googleMaps: "https://maps", rome2rio: "https://rome2rio" },
      checkedAt: "2026-12-13T00:00:00.000Z",
    };
    const ranked = rankOptions([
      { ...base, mode: "flight", durationMinutes: 60, fareStatus: "na", fare: undefined },
      { ...base, mode: "train", durationMinutes: 100, fare: { minInr: 1_000, maxInr: 2_000 } },
      { ...base, mode: "coach", durationMinutes: 180, fare: { minInr: 400, maxInr: 800 } },
      { ...base, mode: "drive", durationMinutes: 240, fare: { minInr: 3_000, maxInr: 4_000 } },
    ]);
    expect(ranked).toHaveLength(3);
    expect(ranked.map((option) => option.mode)).toContain("train");
  });
});
