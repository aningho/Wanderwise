import { z } from "zod";

import { sourceSchema } from "@/lib/schemas/plan";

export const priceStatusSchema = z.enum(["found", "estimate", "na"]);
export type PriceStatus = z.infer<typeof priceStatusSchema>;

const nullableString = z.string().nullable();
const nullableNumber = z.number().nullable();

export const hotelOptionSchema = z.object({
  tier: z.enum(["Budget", "Best value", "Comfort"]),
  name: z.string(),
  stars: nullableNumber,
  guestRating: nullableNumber,
  reviewCount: nullableNumber,
  area: nullableString,
  pricePerNight: nullableNumber,
  totalForStay: nullableNumber,
  priceStatus: priceStatusSchema,
  amenities: z.array(z.string()),
  reviewHighlights: z.array(z.string()),
  bookingUrl: nullableString,
  sourceName: nullableString,
  sourceUrl: nullableString,
  checkedAt: nullableString,
});

export const hotelsContentSchema = z.object({
  options: z.array(hotelOptionSchema),
});

export const hotelsResultSchema = hotelsContentSchema.extend({
  sources: z.array(sourceSchema),
  checkedAt: z.string(),
  note: z.string().nullable(),
});

export const transportModeSchema = z.enum(["Train", "Bus", "Flight"]);

export const transportFareSchema = z.object({
  travelClass: z.string(),
  price: nullableNumber,
});

export const transportOptionSchema = z.object({
  direction: z.enum(["outbound", "return"]),
  mode: transportModeSchema,
  name: z.string(),
  number: nullableString,
  operator: nullableString,
  busType: nullableString,
  airline: nullableString,
  departure: nullableString,
  arrival: nullableString,
  duration: nullableString,
  runsOn: nullableString,
  fare: nullableNumber,
  fares: z.array(transportFareSchema),
  bookingUrl: nullableString,
  sourceName: nullableString,
  sourceUrl: nullableString,
  checkedAt: nullableString,
});

export const transportContentSchema = z.object({
  options: z.array(transportOptionSchema),
});

export const transportResultSchema = transportContentSchema.extend({
  sources: z.array(sourceSchema),
  checkedAt: z.string(),
  note: z.string().nullable(),
});

export const foodPlaceSchema = z.object({
  name: z.string(),
  type: z.enum(["restaurant", "street food", "cafe", "dhaba", "sweet shop"]),
  area: nullableString,
  cuisine: nullableString,
  vegFriendly: z.enum(["yes", "no", "unknown"]),
  famousFor: z.array(z.string()),
  typicalPrice: nullableNumber,
  priceUnit: z.enum(["per dish", "per person", "for two"]).nullable(),
  priceStatus: priceStatusSchema,
  rating: nullableNumber,
  mapsLink: nullableString,
  sourceName: nullableString,
  sourceUrl: nullableString,
  checkedAt: nullableString,
});

export const foodDaySchema = z.object({
  day: z.number().int(),
  breakfast: foodPlaceSchema.nullable(),
  lunch: foodPlaceSchema.nullable(),
  dinner: foodPlaceSchema.nullable(),
  snacks: foodPlaceSchema.nullable(),
});

export const foodContentSchema = z.object({
  mustTry: z.array(z.string()),
  days: z.array(foodDaySchema),
});

export const foodResultSchema = foodContentSchema.extend({
  sources: z.array(sourceSchema),
  checkedAt: z.string(),
  note: z.string().nullable(),
});

export const enrichmentRequestSchema = z
  .object({
    destination: z.string().trim().min(1).max(120),
    from: z.string().trim().max(120).optional(),
    days: z.number().int().min(1).max(21),
    people: z.number().int().min(1).max(30).optional(),
    budget: z.number().min(0).max(1_000_000_000).optional(),
    budgetMode: z.enum(["per_person", "total"]).optional(),
    startDate: z.string().optional(),
    travelType: z.enum(["One Way", "Round Trip", "Multi-City"]).optional(),
    travelModes: z.array(z.string()).optional(),
    accommodation: z.array(z.string()).optional(),
    foodPreference: z.string().optional(),
    dietaryRestriction: z.string().optional(),
    allergies: z.string().optional(),
    peopleWithKids: z.boolean().optional(),
    peopleWithSeniors: z.boolean().optional(),
  })
  .strict();

export type HotelOption = z.infer<typeof hotelOptionSchema>;
export type HotelsResult = z.infer<typeof hotelsResultSchema>;
export type TransportOption = z.infer<typeof transportOptionSchema>;
export type TransportResult = z.infer<typeof transportResultSchema>;
export type FoodPlace = z.infer<typeof foodPlaceSchema>;
export type FoodDay = z.infer<typeof foodDaySchema>;
export type FoodResult = z.infer<typeof foodResultSchema>;
export type EnrichmentRequest = z.infer<typeof enrichmentRequestSchema>;
