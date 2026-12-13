import { describe, expect, it } from "vitest";

import { getTripTargets } from "@/lib/ai/trip-targets";
import { allocateFood, type FoodDayShape } from "@/lib/food/allocate";
import type { FoodCandidate } from "@/lib/food/types";
import type { RateInfo } from "@/lib/currency/rates";

const rate: RateInfo = {
  currency: "SGD",
  rate: 71.37,
  source: "live",
  asOf: "2026-12-13",
};

function candidate(index: number, overrides: Partial<FoodCandidate> = {}): FoodCandidate {
  return {
    id: `candidate-${index}`,
    name: `Singapore Place ${index}`,
    source: "google_places",
    placeId: `place-${index}`,
    area: "Singapore",
    cuisine: "Local",
    types: ["restaurant", "cafe", "food"],
    rating: 4.3,
    ratingCount: 1000 + index,
    priceLocal: { min: 12, max: 18, currency: "SGD" },
    priceUnit: "per_person",
    priceStatus: "found",
    dietaryTags: [],
    mapsUrl: `https://www.google.com/maps/search/?api=1&query=place-${index}`,
    sourceName: "Google Places",
    sourceUrl: null,
    checkedAt: "2026-12-13",
    ...overrides,
  };
}

function dayShapes(days: number): FoodDayShape[] {
  return Array.from({ length: days }, (_, index) => ({
    day: index + 1,
    availability:
      index === 0 && days > 1
        ? "arrival"
        : index === days - 1 && days > 1
          ? "departure"
          : "full",
  }));
}

function targetsFor(days: number) {
  return getTripTargets({ days, people: 2, pace: "Balanced" });
}

function run(days: number, candidates: FoodCandidate[], mustTry: string[] = []) {
  return allocateFood({
    candidates,
    mustTry,
    days: dayShapes(days),
    targets: targetsFor(days),
    city: "Singapore",
    countryName: "Singapore",
    currency: "SGD",
    rate,
    budgetPerMealInr: 900,
    foodPreference: "Veg",
  });
}

function allPlaces(allocation: ReturnType<typeof run>) {
  return allocation.days.flatMap((day) => [
    day.breakfast,
    day.lunch,
    day.snacks,
    day.dinner,
  ]);
}

describe("food allocation", () => {
  it("fills four slots on every day with real candidates", () => {
    const candidates = Array.from({ length: 20 }, (_, index) => candidate(index + 1));
    const allocation = run(3, candidates);

    expect(allocation.days).toHaveLength(3);
    for (const day of allocation.days) {
      expect(day.breakfast).not.toBeNull();
      expect(day.lunch).not.toBeNull();
      expect(day.snacks).not.toBeNull();
      expect(day.dinner).not.toBeNull();
    }
    expect(allocation.realCount).toBe(12);
    expect(allocation.dishStopCount).toBe(0);
    expect(allocation.foundPriceCount).toBeGreaterThan(0);
    expect(allocation.days[0].lunch?.priceInr).toBeGreaterThan(0);
    expect(allocation.days[0].lunch?.currency).toBe("SGD");
  });

  it("honours the repeat rules when the pool is short", () => {
    const candidates = Array.from({ length: 5 }, (_, index) => candidate(index + 1));
    const allocation = run(3, candidates);
    const counts = new Map<string, number>();

    for (const day of allocation.days) {
      const names = [day.breakfast, day.lunch, day.snacks, day.dinner]
        .filter((place): place is NonNullable<typeof place> => Boolean(place))
        .map((place) => place.name);
      expect(new Set(names).size).toBe(names.length);
      for (let index = 0; index + 1 < names.length; index += 1) {
        expect(names[index]).not.toBe(names[index + 1]);
      }
      for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    for (const count of counts.values()) expect(count).toBeLessThanOrEqual(2);
  });

  it("excludes a meat-focused place for a vegetarian traveller", () => {
    const meat = candidate(1, {
      name: "Singapore Steakhouse",
      types: ["steak_house", "restaurant"],
      cuisine: "Steak",
    });
    const veg = candidate(2, {
      name: "Komala Vilas",
      types: ["indian_restaurant", "vegetarian_restaurant", "restaurant"],
      cuisine: "Indian",
      dietaryTags: ["vegetarian"],
    });
    const allocation = run(1, [meat, veg]);
    const names = allPlaces(allocation).map((place) => place?.name);

    expect(names).not.toContain("Singapore Steakhouse");
    expect(names).toContain("Komala Vilas");
  });

  it("never leaves a slot empty without candidates or mustTry", () => {
    const allocation = run(1, [], ["Laksa", "Chicken rice"]);
    const places = allPlaces(allocation);

    expect(places).toHaveLength(4);
    expect(allocation.dishStopCount).toBe(4);
    for (const place of places) {
      expect(place?.name).toMatch(/^Try /);
      expect(place?.source).toBe("general");
      expect(place?.placeId).toBeNull();
      expect(place?.mapsLink).toContain("https://www.google.com/maps/search/?api=1");
    }
    expect(places[0]?.name).toContain("Laksa");
  });

  it("prefers the cheaper place when the price is far above the meal budget", () => {
    const cheap = candidate(1, {
      name: "Cheap Hawker",
      priceLocal: { min: 5, currency: "SGD" },
      rating: 4.1,
    });
    const expensive = candidate(2, {
      name: "Expensive Restaurant",
      priceLocal: { min: 500, currency: "SGD" },
      rating: 4.9,
      ratingCount: 10000,
    });
    const allocation = run(1, [cheap, expensive]);
    const first = allocation.days[0].breakfast;
    expect(first?.name).toBe("Cheap Hawker");
  });

  it("scales to 7 and 10 day trips", () => {
    const seven = run(7, Array.from({ length: 40 }, (_, index) => candidate(index + 1)));
    const ten = run(10, Array.from({ length: 60 }, (_, index) => candidate(index + 1)));
    expect(allPlaces(seven)).toHaveLength(28);
    expect(allPlaces(ten)).toHaveLength(40);
  });
});
