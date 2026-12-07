import { describe, expect, it } from "vitest";

import { routingConfig } from "@/lib/routing/config";
import { interestScoreFor } from "@/lib/routing/interests";
import { scorePlace, selectPlaces, type SelectablePlace } from "@/lib/routing/select";

const config = { ...routingConfig(), maxStops: 24, maxRadiusKm: 60 };

function place(overrides: Partial<SelectablePlace> & { placeId: string; name: string }): SelectablePlace {
  return {
    reviewsCount: 1000,
    rating: 4.5,
    types: ["tourist_attraction"],
    primaryType: "tourist_attraction",
    businessStatus: "OPERATIONAL",
    location: { lat: 26.9, lng: 75.8 },
    ...overrides,
  };
}

describe("interest mapping", () => {
  it("scores a strong type match highest", () => {
    expect(
      interestScoreFor({ name: "Albert Hall", types: ["tourist_attraction", "museum"], primaryType: "museum" }, [
        "History",
      ]),
    ).toBe(1);
  });

  it("scores a name-only match as a weak match", () => {
    expect(
      interestScoreFor({ name: "Old Fort Road", types: ["tourist_attraction"], primaryType: "tourist_attraction" }, [
        "History",
      ]),
    ).toBe(0.5);
  });

  it("scores an unrelated place at zero", () => {
    expect(
      interestScoreFor({ name: "Central Plaza", types: ["plaza"], primaryType: "plaza" }, ["History"]),
    ).toBe(0);
  });

  it("is neutral when no interests are chosen", () => {
    expect(
      interestScoreFor({ name: "Anything", types: ["museum"], primaryType: "museum" }, []),
    ).toBe(0.5);
  });

  it("ignores unknown interest labels", () => {
    expect(
      interestScoreFor({ name: "Anything", types: ["museum"], primaryType: "museum" }, ["Underwater Basket Weaving"]),
    ).toBe(0.5);
  });
});

describe("scoring", () => {
  it("keeps popularity, interest and the rating bonus in range", () => {
    const scored = scorePlace(
      place({ placeId: "a", name: "A", reviewsCount: 5000, rating: 4.5 }),
      { maxReviews: 5000, interests: ["History"] },
    );
    expect(scored.popularity).toBeCloseTo(1, 5);
    expect(scored.interest).toBe(0);
    expect(scored.ratingBonus).toBeCloseTo(0.5, 5);
    expect(scored.score).toBeCloseTo(0.6 + 0 + 0.05, 5);
  });

  it("clamps the rating bonus", () => {
    expect(scorePlace(place({ placeId: "a", name: "A", rating: 3 }), { maxReviews: 10, interests: [] }).ratingBonus).toBe(0);
    expect(scorePlace(place({ placeId: "a", name: "A", rating: 5 }), { maxReviews: 10, interests: [] }).ratingBonus).toBe(1);
  });
});

describe("selection", () => {
  const pool = [
    place({ placeId: "temple1", name: "Old Temple", reviewsCount: 9000, primaryType: "hindu_temple", types: ["hindu_temple"] }),
    place({ placeId: "temple2", name: "New Temple", reviewsCount: 8000, primaryType: "hindu_temple", types: ["hindu_temple"] }),
    place({ placeId: "temple3", name: "Small Temple", reviewsCount: 7000, primaryType: "hindu_temple", types: ["hindu_temple"] }),
    place({ placeId: "museum1", name: "City Museum", reviewsCount: 6000, primaryType: "museum", types: ["museum"] }),
    place({ placeId: "park1", name: "Central Park", reviewsCount: 5000, primaryType: "park", types: ["park"] }),
    place({ placeId: "mall1", name: "Grand Mall", reviewsCount: 4000, primaryType: "shopping_mall", types: ["shopping_mall"] }),
  ];

  it("always keeps the most reviewed place", () => {
    const result = selectPlaces({ places: pool, want: 2, interests: [], config });
    expect(result.selected[0].placeId).toBe("temple1");
  });

  it("raises an interest match above a slightly more popular non-match", () => {
    const withInterest = selectPlaces({ places: pool, want: 2, interests: ["Art"], config });
    expect(withInterest.selected.map((item) => item.placeId)).toContain("museum1");
    const withMuseum = selectPlaces({
      places: [
        place({ placeId: "popular", name: "Popular Plaza", reviewsCount: 10000, primaryType: "plaza", types: ["plaza"] }),
        place({ placeId: "museum", name: "City Museum", reviewsCount: 8500, primaryType: "museum", types: ["museum"] }),
      ],
      want: 1,
      interests: ["Art"],
      config,
    });
    expect(withMuseum.selected.map((item) => item.placeId)).toContain("popular");
  });

  it("drops a far outlier unless it is a top-3 place", () => {
    const result = selectPlaces({
      places: [
        ...pool,
        place({ placeId: "far", name: "Far Fort", reviewsCount: 10, location: { lat: 30, lng: 80 } }),
      ],
      want: 7,
      interests: [],
      config,
    });
    expect(result.droppedOutliers).toContain("far");
    expect(result.selected.map((item) => item.placeId)).not.toContain("far");
  });

  it("keeps a top-3 outlier as a day trip", () => {
    const result = selectPlaces({
      places: [
        place({ placeId: "near1", name: "Near One", reviewsCount: 100 }),
        place({ placeId: "near2", name: "Near Two", reviewsCount: 90 }),
        place({ placeId: "big", name: "Big Fort", reviewsCount: 90000, location: { lat: 31, lng: 81 } }),
      ],
      want: 3,
      interests: [],
      config,
    });
    expect(result.selected.map((item) => item.placeId)).toContain("big");
  });

  it("applies the 40% primary-type soft cap", () => {
    const result = selectPlaces({
      places: [
        ...pool,
        place({ placeId: "mall2", name: "Second Mall", reviewsCount: 3000, primaryType: "shopping_mall", types: ["shopping_mall"] }),
        place({ placeId: "mall3", name: "Third Mall", reviewsCount: 2000, primaryType: "shopping_mall", types: ["shopping_mall"] }),
      ],
      want: 5,
      interests: [],
      config,
    });
    const malls = result.selected.filter((item) => item.primaryTypeKey === "shopping_mall");
    expect(malls.length).toBeLessThanOrEqual(Math.floor(5 * 0.4));
    expect(result.droppedByTypeCap.length).toBeGreaterThan(0);
  });

  it("honours the hard stop cap", () => {
    const many = Array.from({ length: 40 }, (_, index) =>
      place({
        placeId: `p${index}`,
        name: `Place ${index}`,
        reviewsCount: 1000 - index,
        primaryType: index % 2 === 0 ? "museum" : "park",
        types: [index % 2 === 0 ? "museum" : "park"],
        location: { lat: 26.9 + index * 0.0001, lng: 75.8 + index * 0.0001 },
      }),
    );
    const result = selectPlaces({ places: many, want: 40, interests: [], config });
    expect(result.selected.length).toBe(24);
    expect(result.backups.length).toBe(16);
  });

  it("ignores places without coordinates and closed places", () => {
    const result = selectPlaces({
      places: [
        place({ placeId: "no-loc", name: "No Location", location: undefined }),
        place({ placeId: "closed", name: "Closed", businessStatus: "CLOSED_PERMANENTLY" }),
        place({ placeId: "ok", name: "Fine" }),
      ],
      want: 3,
      interests: [],
      config,
    });
    expect(result.selected.map((item) => item.placeId)).toEqual(["ok"]);
  });

  it("returns an empty selection for an empty pool", () => {
    const result = selectPlaces({ places: [], want: 5, interests: [], config });
    expect(result.selected).toEqual([]);
  });
});
