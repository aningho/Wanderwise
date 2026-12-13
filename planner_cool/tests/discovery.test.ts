import { describe, expect, it } from "vitest";

import {
  annotateDiscovery,
  balanceDayTiers,
  gemScore,
  hiddenGemQuery,
  sortPoolForDiscovery,
  tierForPlace,
} from "@/lib/places/discovery";
import type { PlacePoolItem, PlannedDay } from "@/lib/places/types";

function place(
  id: string,
  rating: number,
  reviews: number,
  rank: number,
): PlacePoolItem {
  return {
    placeId: id,
    name: id,
    rank,
    reviewsCount: reviews,
    rating,
    address: "",
    source: "google_places",
    generic: false,
    types: [],
    primaryType: null,
  };
}

const popular = place("Popular", 4.7, 50_000, 1);
const mid = place("Mid", 4.5, 2_000, 2);
const gemHigh = place("Gem High", 4.8, 120, 5);
const gemLow = place("Gem Low", 4.4, 200, 6);
const pool = [popular, mid, gemHigh, gemLow];

function day(dayNumber: number, places: PlacePoolItem[]): PlannedDay {
  return {
    day: dayNumber,
    availability: "full",
    places,
    extras: [],
  };
}

describe("hidden gem scoring", () => {
  it("scores a high-rated low-review place above a famous one", () => {
    expect(gemScore(gemHigh, pool)).toBeGreaterThan(gemScore(popular, pool));
  });

  it("tags only high-rated, low-review places as gems", () => {
    expect(tierForPlace(gemHigh, pool)).toBe("gem");
    expect(tierForPlace(popular, pool)).toBe("anchor");
  });

  it("keeps the famous order in famous mode", () => {
    expect(sortPoolForDiscovery(pool, "famous").map((item) => item.placeId)).toEqual([
      "Popular",
      "Mid",
      "Gem High",
      "Gem Low",
    ]);
  });

  it("starts gems mode with one anchor and then the gem scores", () => {
    const sorted = sortPoolForDiscovery(pool, "gems");
    expect(sorted[0]?.placeId).toBe("Popular");
    expect(sorted.slice(1).map((item) => item.placeId)).toContain("Gem High");
    expect(annotateDiscovery(pool, "gems").every((item) => item.tier)).toBe(true);
  });

  it("balances a gem across days without adding places", () => {
    const planned = [
      day(1, [
        { ...popular, tier: "anchor" },
        { ...mid, tier: "anchor" },
      ]),
      day(2, [
        { ...gemHigh, tier: "gem" },
        { ...gemLow, tier: "gem" },
      ]),
    ];
    const balanced = balanceDayTiers(planned, "balanced");
    expect(balanced.every((item) => item.places.some((candidate) => candidate.tier === "gem"))).toBe(true);
    expect(balanced[0]?.places.some((item) => item.tier === "anchor")).toBe(true);
    expect(balanced.flatMap((item) => item.places).length).toBe(4);
  });

  it("builds the documented hidden-gem query", () => {
    expect(hiddenGemQuery("Kyoto")).toBe(
      "hidden gems and lesser-known attractions in Kyoto",
    );
  });
});
