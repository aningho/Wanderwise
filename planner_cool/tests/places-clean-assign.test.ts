import { describe, expect, it } from "vitest";

import { assignPlacesToDays } from "@/lib/places/assign";
import {
  cleanPlaces,
  dedupePlaces,
  isDuplicateOf,
  mergeIntoPool,
  normalizeName,
  rankPlaces,
} from "@/lib/places/clean";
import type { PlacePoolItem } from "@/lib/places/types";

function place(overrides: Partial<PlacePoolItem> & { placeId: string; name: string }): PlacePoolItem {
  return {
    rank: null,
    reviewsCount: 100,
    rating: 4.5,
    address: "",
    source: "google_places",
    generic: false,
    types: ["tourist_attraction"],
    primaryType: "tourist_attraction",
    ...overrides,
  };
}

describe("name normalisation", () => {
  it("removes punctuation, diacritics, filler and alias words", () => {
    expect(normalizeName("The City Palace Museum")).toBe("city");
    expect(normalizeName("Amber Fort")).toBe("amber");
    expect(normalizeName("Hawa Mahal, Jaipur")).toBe("hawa jaipur");
    expect(normalizeName("Café  L’Étoile")).toBe("cafe l etoile");
  });
});

describe("dedupe", () => {
  it("drops the same place id twice", () => {
    const first = place({ placeId: "same", name: "Amber Fort", reviewsCount: 200 });
    const second = place({ placeId: "same", name: "Amber Fort", reviewsCount: 100 });
    const { kept, dropped } = dedupePlaces([first, second]);
    expect(kept).toHaveLength(1);
    expect(dropped).toBe(1);
    expect(kept[0].reviewsCount).toBe(200);
  });

  it("treats Amber Fort and Amer Fort as duplicates", () => {
    expect(
      isDuplicateOf(place({ placeId: "a", name: "Amber Fort" }), place({ placeId: "b", name: "Amer Fort" })),
    ).toBe(true);
  });

  it("treats City Palace and City Palace Museum as duplicates and keeps the more rated", () => {
    const palace = place({ placeId: "a", name: "City Palace", reviewsCount: 5000 });
    const museum = place({ placeId: "b", name: "City Palace Museum", reviewsCount: 9000 });
    const { kept } = dedupePlaces([palace, museum]);
    expect(kept).toHaveLength(1);
    expect(kept[0].placeId).toBe("b");
  });

  it("ignores punctuation-only differences", () => {
    expect(
      isDuplicateOf(
        place({ placeId: "a", name: "Jantar Mantar!" }),
        place({ placeId: "b", name: "Jantar   Mantar" }),
      ),
    ).toBe(true);
  });

  it("keeps genuinely different places apart", () => {
    const { kept } = dedupePlaces([
      place({ placeId: "a", name: "Amber Fort" }),
      place({ placeId: "b", name: "Nahargarh Fort" }),
      place({ placeId: "c", name: "Jal Mahal" }),
    ]);
    expect(kept).toHaveLength(3);
  });

  it("does not add a repeated page-2 entry twice", () => {
    const pool = [place({ placeId: "a", name: "Amber Fort" })];
    const merged = mergeIntoPool(pool, [
      place({ placeId: "a", name: "Amber Fort" }),
      place({ placeId: "b", name: "Hawa Mahal" }),
    ]);
    expect(merged.map((item) => item.placeId)).toEqual(["a", "b"]);
  });
});

describe("ranking and thresholds", () => {
  it("sorts by number of ratings and breaks ties by rating", () => {
    const ranked = rankPlaces([
      place({ placeId: "a", name: "A", reviewsCount: 100, rating: 4.9 }),
      place({ placeId: "b", name: "B", reviewsCount: 300, rating: 4.2 }),
      place({ placeId: "c", name: "C", reviewsCount: 100, rating: 4.7 }),
    ]);
    expect(ranked.map((item) => item.name)).toEqual(["B", "A", "C"]);
    expect(ranked.map((item) => item.rank)).toEqual([1, 2, 3]);
  });

  it("relaxes thresholds only when the pool is short", () => {
    const incoming = [
      place({ placeId: "a", name: "A", reviewsCount: 100, rating: 4.5 }),
      place({ placeId: "b", name: "B", reviewsCount: 8, rating: 4.2 }),
      place({ placeId: "c", name: "C", reviewsCount: 100, rating: 3.8 }),
    ];

    const enough = cleanPlaces(incoming, { want: 1, minRating: 4, minReviews: 20 });
    expect(enough.places).toHaveLength(1);
    expect(enough.usedMinReviews).toBe(20);
    expect(enough.usedMinRating).toBe(4);

    const short = cleanPlaces(incoming, { want: 3, minRating: 4, minReviews: 20 });
    expect(short.places).toHaveLength(3);
    expect(short.usedMinReviews).toBe(5);
    expect(short.usedMinRating).toBe(3.6);
  });

  it("drops permanently closed and temporarily closed places", () => {
    const result = cleanPlaces(
      [
        place({ placeId: "a", name: "Open", businessStatus: "OPERATIONAL" }),
        place({ placeId: "b", name: "Gone", businessStatus: "CLOSED_PERMANENTLY" }),
        place({ placeId: "c", name: "Paused", businessStatus: "CLOSED_TEMPORARILY" }),
      ],
      { want: 1 },
    );
    expect(result.places.map((item) => item.name)).toEqual(["Open"]);
  });

  it("keeps malls and bars out of the tourist pool", () => {
    const result = cleanPlaces(
      [
        place({ placeId: "a", name: "Amber Fort" }),
        place({ placeId: "b", name: "Mall", types: ["shopping_mall"], primaryType: "shopping_mall" }),
        place({ placeId: "c", name: "Club", types: ["night_club"], primaryType: "night_club" }),
      ],
      { want: 1 },
    );
    expect(result.places.map((item) => item.name)).toEqual(["Amber Fort"]);
  });
});

describe("assignment", () => {
  const jaipur = [
    place({ placeId: "a", name: "Amber Fort", rank: 1, reviewsCount: 9000, location: { lat: 26.9855, lng: 75.8513 } }),
    place({ placeId: "b", name: "Hawa Mahal", rank: 2, reviewsCount: 8000, location: { lat: 26.9239, lng: 75.8267 } }),
    place({ placeId: "c", name: "City Palace", rank: 3, reviewsCount: 7000, location: { lat: 26.9258, lng: 75.8237 } }),
    place({ placeId: "d", name: "Jantar Mantar", rank: 4, reviewsCount: 6000, location: { lat: 26.9244, lng: 75.8245 } }),
    place({ placeId: "e", name: "Nahargarh Fort", rank: 5, reviewsCount: 5000, location: { lat: 26.9965, lng: 75.8395 } }),
    place({ placeId: "f", name: "Albert Hall", rank: 6, reviewsCount: 4000, location: { lat: 26.9119, lng: 75.8194 } }),
  ];

  it("puts the most-rated place on day 1", () => {
    const result = assignPlacesToDays({
      pool: jaipur,
      quotas: [
        { day: 1, touristPlaces: 3 },
        { day: 2, touristPlaces: 3 },
      ],
    });
    expect(result.days[0].places[0].placeId).toBe("a");
    expect(result.days[1].places[0].rank).toBe(2);
  });

  it("respects per-day quotas", () => {
    const result = assignPlacesToDays({
      pool: jaipur,
      quotas: [
        { day: 1, touristPlaces: 1 },
        { day: 2, touristPlaces: 2 },
        { day: 3, touristPlaces: 3 },
      ],
    });
    expect(result.days.map((day) => day.places.length)).toEqual([1, 2, 3]);
  });

  it("handles missing locations by rank order", () => {
    const noLocations = jaipur.map((item) => ({ ...item, location: undefined }));
    const result = assignPlacesToDays({
      pool: noLocations,
      quotas: [{ day: 1, touristPlaces: 2 }, { day: 2, touristPlaces: 2 }],
    });
    expect(result.days[0].places.map((item) => item.rank)).toEqual([1, 2]);
    expect(result.days[1].places.map((item) => item.rank)).toEqual([3, 4]);
  });

  it("keeps leftovers as backups sorted by rank", () => {
    const result = assignPlacesToDays({
      pool: jaipur,
      quotas: [{ day: 1, touristPlaces: 2 }, { day: 2, touristPlaces: 2 }],
    });
    expect(result.backups.map((item) => item.rank)).toEqual([5, 6]);
  });

  it("returns empty days when the pool is empty", () => {
    const result = assignPlacesToDays({
      pool: [],
      quotas: [{ day: 1, touristPlaces: 3 }],
    });
    expect(result.days[0].places).toEqual([]);
    expect(result.backups).toEqual([]);
  });

  it("groups close places together", () => {
    const result = assignPlacesToDays({
      pool: jaipur,
      quotas: [{ day: 1, touristPlaces: 2 }, { day: 2, touristPlaces: 4 }],
    });
    const names = result.days[0].places.map((item) => item.name);
    expect(names[0]).toBe("Amber Fort");
    expect(names).toContain("Nahargarh Fort");
  });

  it("spreads a short pool so no day is left without a place", () => {
    const shortPool = jaipur.slice(0, 6);
    const result = assignPlacesToDays({
      pool: shortPool,
      quotas: [
        { day: 1, touristPlaces: 2 },
        { day: 2, touristPlaces: 5 },
        { day: 3, touristPlaces: 5 },
        { day: 4, touristPlaces: 4 },
        { day: 5, touristPlaces: 2 },
      ],
    });
    const counts = result.days.map((day) => day.places.length);
    expect(counts.every((count) => count >= 1)).toBe(true);
    expect(counts.reduce((sum, count) => sum + count, 0)).toBe(shortPool.length);
  });

  it("gives every day one place before any day gets a second", () => {
    const result = assignPlacesToDays({
      pool: jaipur.slice(0, 4),
      quotas: [
        { day: 1, touristPlaces: 2 },
        { day: 2, touristPlaces: 5 },
        { day: 3, touristPlaces: 5 },
        { day: 4, touristPlaces: 4 },
        { day: 5, touristPlaces: 2 },
      ],
    });
    expect(result.days.map((day) => day.places.length)).toEqual([1, 1, 1, 1, 0]);
  });

  it("fills quotas exactly when the pool is large enough", () => {
    const result = assignPlacesToDays({
      pool: jaipur,
      quotas: [
        { day: 1, touristPlaces: 2 },
        { day: 2, touristPlaces: 3 },
      ],
    });
    expect(result.days.map((day) => day.places.length)).toEqual([2, 3]);
  });
});
