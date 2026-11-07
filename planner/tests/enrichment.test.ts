import { describe, expect, it } from "vitest";

import {
  foodPlaceSchema,
  hotelOptionSchema,
  priceStatusSchema,
  transportOptionSchema,
} from "@/lib/schemas/enrichment";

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

  it("accepts train and bus options and rejects an unknown mode", () => {
    expect(transportOptionSchema.safeParse(train).success).toBe(true);
    expect(transportOptionSchema.safeParse(bus).success).toBe(true);
    expect(transportOptionSchema.safeParse({ ...train, mode: "Rocket" }).success).toBe(false);
  });

  it("accepts a food place and rejects an invalid veg flag", () => {
    expect(foodPlaceSchema.safeParse(food).success).toBe(true);
    expect(foodPlaceSchema.safeParse({ ...food, vegFriendly: "maybe" }).success).toBe(false);
    expect(foodPlaceSchema.safeParse({ ...food, priceStatus: "guess" }).success).toBe(false);
  });
});
