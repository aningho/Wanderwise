import { z } from "zod";

import { sourceSchema, type Source } from "@/lib/schemas/plan";

export const priceStatusSchema = z.enum(["found", "estimate", "na"]);
export type PriceStatus = z.infer<typeof priceStatusSchema>;

const nullableString = z.string().nullable();
const nullableNumber = z.number().nullable();

/**
 * What Gemini is allowed to fill in. Deliberately narrower than the public
 * hotel type: the model must never invent a MakeMyTrip id, link kind or price
 * source. Those are added by our own code from real data.
 */
export const hotelAiOptionSchema = z.object({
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

export const hotelOptionSchema = hotelAiOptionSchema.extend({
  // Part 1 (MakeMyTrip): every new field is optional so old saved plans and
  // older responses still parse.
  mmtHotelId: z.string().nullable().optional(),
  taxesAndFees: nullableNumber.optional(),
  bookingUrlKind: z.enum(["hotel", "search"]).optional(),
  priceSource: z.enum(["browser", "search"]).optional(),
  // MakeMyTrip sometimes rates out of 5 ("4/5") and sometimes out of 10
  // ("8.7/10"). This records which scale the source used so the UI can print
  // the number exactly as it was written instead of guessing.
  ratingScale: z.number().nullable().optional(),
  // When the source prints a band word instead of a number, e.g.
  // "Very Good(139 RATINGS)", keep the word rather than inventing a score.
  ratingLabel: z.string().nullable().optional(),
});

export const hotelsContentSchema = z.object({
  options: z.array(hotelAiOptionSchema),
});

export const hotelsResultSchema = z.object({
  options: z.array(hotelOptionSchema),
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

/**
 * One combined schema for all three enrichment sections.
 *
 * Hotels, transport and food used to be three separate Gemini calls started at
 * once. They research different sources but have the same honesty rules, so one
 * call returning one object is cheaper and can never half-fail.
 */
export const combinedEnrichmentSchema = z.object({
  hotels: hotelsContentSchema,
  transport: transportContentSchema,
  food: foodContentSchema,
});

export type CombinedEnrichment = z.infer<typeof combinedEnrichmentSchema>;

/** What /api/enrich/all returns: all three sections plus their sources. */
export type CombinedEnrichmentResult = CombinedEnrichment & {
  sources: Source[];
  degraded: boolean;
  checkedAt: string;
};

export const enrichmentRequestSchema = z
  .object({
    destination: z.string().trim().min(1).max(120),
    from: z.string().trim().max(120).optional(),
    days: z.number().int().min(1).max(21),
    people: z.number().int().min(1).max(30).optional(),
    budget: z.number().min(0).max(1_000_000_000).optional(),
    budgetMode: z.enum(["per_person", "total"]).optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
    travelType: z.enum(["One Way", "Round Trip", "Multi-City"]).optional(),
    travelModes: z.array(z.string()).optional(),
    accommodation: z.array(z.string()).optional(),
    foodPreference: z.string().optional(),
    dietaryRestriction: z.string().optional(),
    allergies: z.string().optional(),
    peopleWithKids: z.boolean().optional(),
    peopleWithSeniors: z.boolean().optional(),
    // Part 4: the planner targets let the food search aim for enough places.
    pace: z.string().optional(),
    interests: z.array(z.string()).optional(),
    tripTargets: z
      .object({
        foodPerFullDay: z.number().int().min(2).max(6),
        foodTarget: z.number().int().min(1).max(120),
        foodCandidateTarget: z.number().int().min(1).max(200),
        ageRule: z.enum(["kids", "seniors", "adults"]),
        sightsPerDayMin: z.number().int().min(1).max(8),
        sightsPerDayMax: z.number().int().min(1).max(8),
      })
      .optional(),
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
