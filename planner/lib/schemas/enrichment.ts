import { z } from "zod";

import { sourceSchema, tripPlanSchema } from "@/lib/schemas/plan";
import { tripRequestSchema } from "@/lib/schemas/tripRequest";

const nullableText = z.string().nullable();
const nullableNumber = z.number().nullable();
const priceStatus = z.enum(["found", "estimate", "na"]);

const sourceFields = {
  sourceName: z.string(),
  sourceUrl: z.string(),
  checkedAt: z.string(),
};

export const hotelSchema = z.object({
  name: z.string(),
  stars: nullableNumber,
  guestRating: nullableNumber,
  reviewCount: nullableNumber,
  area: nullableText,
  pricePerNight: nullableNumber,
  totalForStay: nullableNumber,
  priceStatus,
  amenities: z.array(z.string()),
  reviewHighlights: z.array(z.string()),
  bookingUrl: nullableText,
  alsoFoundOn: z
    .array(z.object({ name: z.string(), url: z.string() }))
    .optional()
    .default([]),
  ...sourceFields,
});

const fareSchema = z.object({
  className: z.string(),
  price: nullableNumber,
  priceStatus,
});

export const trainSchema = z.object({
  name: z.string(),
  number: nullableText,
  departure: nullableText,
  arrival: nullableText,
  duration: nullableText,
  runsOn: nullableText,
  fares: z.array(fareSchema),
  bookingUrl: nullableText,
  direction: z.enum(["outbound", "return"]),
  priceStatus,
  ...sourceFields,
});

export const busSchema = z.object({
  operator: z.string(),
  busType: nullableText,
  departure: nullableText,
  arrival: nullableText,
  duration: nullableText,
  fare: nullableNumber,
  rating: nullableNumber,
  bookingUrl: nullableText,
  direction: z.enum(["outbound", "return"]),
  priceStatus,
  ...sourceFields,
});

export const flightSchema = z.object({
  airline: z.string(),
  flightNumber: nullableText,
  departure: nullableText,
  arrival: nullableText,
  duration: nullableText,
  stops: nullableText,
  fare: nullableNumber,
  bookingUrl: nullableText,
  direction: z.enum(["outbound", "return"]),
  priceStatus,
  ...sourceFields,
});

export const foodPlaceSchema = z.object({
  name: z.string(),
  type: z.enum(["restaurant", "street food", "cafe", "dhaba", "sweet shop"]),
  area: nullableText,
  cuisine: nullableText,
  vegFriendly: z.enum(["yes", "no", "unknown"]),
  famousFor: z.array(z.string()),
  typicalPrice: nullableNumber,
  priceNote: nullableText,
  priceStatus,
  rating: nullableNumber,
  mapsLink: nullableText,
  ...sourceFields,
});

export const foodDaySchema = z.object({
  day: z.number().int(),
  breakfast: foodPlaceSchema.nullable(),
  lunch: foodPlaceSchema.nullable(),
  dinner: foodPlaceSchema.nullable(),
  snacks: foodPlaceSchema.nullable(),
});

export const hotelEnrichmentSchema = z.object({
  hotels: z.array(hotelSchema).max(3),
  live: z.boolean(),
  note: nullableText,
  checkedAt: z.string(),
  sources: z.array(sourceSchema),
});

export const transportEnrichmentSchema = z.object({
  trains: z.array(trainSchema),
  buses: z.array(busSchema),
  flights: z.array(flightSchema),
  live: z.boolean(),
  note: nullableText,
  checkedAt: z.string(),
  sources: z.array(sourceSchema),
});

export const foodEnrichmentSchema = z.object({
  days: z.array(foodDaySchema),
  mustTry: z.array(z.string()).max(5),
  live: z.boolean(),
  note: nullableText,
  checkedAt: z.string(),
  sources: z.array(sourceSchema),
});

export const hotelAiSchema = z.object({ hotels: z.array(hotelSchema).max(3) });
export const transportAiSchema = z.object({
  trains: z.array(trainSchema),
  buses: z.array(busSchema),
  flights: z.array(flightSchema),
});
export const foodAiSchema = z.object({
  days: z.array(foodDaySchema),
  mustTry: z.array(z.string()).max(5),
});

export const enrichmentRequestSchema = z.object({
  request: tripRequestSchema,
  plan: tripPlanSchema,
});

export type PriceStatus = z.infer<typeof priceStatus>;
export type Hotel = z.infer<typeof hotelSchema>;
export type Train = z.infer<typeof trainSchema>;
export type Bus = z.infer<typeof busSchema>;
export type Flight = z.infer<typeof flightSchema>;
export type FoodPlace = z.infer<typeof foodPlaceSchema>;
export type FoodDay = z.infer<typeof foodDaySchema>;
export type HotelEnrichment = z.infer<typeof hotelEnrichmentSchema>;
export type TransportEnrichment = z.infer<typeof transportEnrichmentSchema>;
export type FoodEnrichment = z.infer<typeof foodEnrichmentSchema>;
export type EnrichmentRequest = z.infer<typeof enrichmentRequestSchema>;
