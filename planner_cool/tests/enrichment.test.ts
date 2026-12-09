import { describe, expect, it } from "vitest";

import {
  foodPlaceSchema,
  hotelOptionSchema,
  priceStatusSchema,
  transportOptionSchema,
} from "@/lib/schemas/enrichment";
import { sanitizeCombined } from "@/lib/enrichment/sanitize";

const checkedAt = "2026-11-07";

const hotel = {
  tier: "Best value" as const,
  name: "Hotel Example",
  stars: 4,
  guestRating: 8.4,
  reviewCount: 1200,
  area: "City centre",
  pricePerNight: 4500,
  totalForStay: 13500,
  priceStatus: "found" as const,
  amenities: ["Breakfast", "Wi-Fi"],
  reviewHighlights: ["Guests like the location.", "Some mention street noise."],
  bookingUrl: "https://www.makemytrip.com/hotels/",
  sourceName: "makemytrip.com",
  sourceUrl: "https://www.makemytrip.com/hotels/",
  checkedAt,
};

const train = {
  direction: "outbound" as const,
  mode: "Train" as const,
  name: "Example Express",
  number: "12600",
  operator: null,
  busType: null,
  airline: null,
  departure: "06:00",
  arrival: "12:30",
  duration: "6h 30m",
  runsOn: "Daily",
  fare: 850,
  fares: [{ travelClass: "SL", price: 420 }],
  bookingUrl: "https://www.makemytrip.com/railways/",
  sourceName: "makemytrip.com",
  sourceUrl: "https://www.makemytrip.com/railways/",
  checkedAt,
};

const bus = {
  ...train,
  mode: "Bus" as const,
  name: "Example Travels",
  number: null,
  busType: "AC Sleeper",
};

const food = {
  name: "Example Dhaba",
  type: "dhaba" as const,
  area: "Highway",
  cuisine: "North Indian",
  vegFriendly: "yes" as const,
  famousFor: ["Dal fry", "Tandoori roti"],
  typicalPrice: 250,
  priceUnit: "per person" as const,
  priceStatus: "found" as const,
  rating: 4.2,
  mapsLink: "https://www.google.com/maps/search/?api=1&query=Example+Dhaba",
  sourceName: "zomato.com",
  sourceUrl: "https://www.zomato.com/example",
  checkedAt,
};

describe("enrichment schemas", () => {
  it("accepts a complete hotel with found prices", () => {
    expect(hotelOptionSchema.safeParse(hotel).success).toBe(true);
    expect(priceStatusSchema.safeParse("na").success).toBe(true);
    expect(priceStatusSchema.safeParse("invented").success).toBe(false);
  });

  it("rejects an invalid hotel price and star type", () => {
    expect(hotelOptionSchema.safeParse({ ...hotel, pricePerNight: "cheap" }).success).toBe(false);
    expect(hotelOptionSchema.safeParse({ ...hotel, stars: "four" }).success).toBe(false);
  });

  it("accepts train and bus options and normalises an unknown mode", () => {
    expect(transportOptionSchema.safeParse(train).success).toBe(true);
    expect(transportOptionSchema.safeParse(bus).success).toBe(true);
    // The wire schema is deliberately lenient (it cannot use transforms); the
    // sanitizer is what normalises and validates. An unknown mode becomes Train.
    const sanitized = sanitizeCombined({
      hotels: { options: [] },
      transport: { options: [{ ...train, mode: "Rocket" }] },
      food: { mustTry: [], days: [] },
    });
    expect(sanitized.transport.items[0]?.mode).toBe("Train");
  });

  it("accepts a food place and marks an invalid veg flag unknown", () => {
    expect(foodPlaceSchema.safeParse(food).success).toBe(true);
    // Strictness moved to the sanitizer for the same reason as above.
    const sanitized = sanitizeCombined({
      hotels: { options: [] },
      transport: { options: [] },
      food: {
        mustTry: [],
        days: [{ day: 1, lunch: { ...food, vegFriendly: "maybe", priceStatus: "guess" } }],
      },
    });
    expect(sanitized.food.items[0]?.lunch?.vegFriendly).toBe("unknown");
    expect(sanitized.food.items[0]?.lunch?.priceStatus).toBe("na");
  });
});

/**
 * Regression guard for the outage this refactor fixed: zod `.transform()` and
 * `.preprocess()` cannot be represented in JSON Schema, so a schema that used
 * them threw before the request was even sent, and every enrichment call failed.
 */
describe("wire schemas stay convertible", () => {
  it("converts every AI-facing schema to JSON Schema", async () => {
    const { z } = await import("zod");
    const {
      combinedEnrichmentSchema,
      hotelsContentSchema,
      transportContentSchema,
      foodContentSchema,
    } = await import("@/lib/schemas/enrichment");

    for (const schema of [
      combinedEnrichmentSchema,
      hotelsContentSchema,
      transportContentSchema,
      foodContentSchema,
    ]) {
      expect(() => z.toJSONSchema(schema, { io: "output" })).not.toThrow();
    }
  });
});
