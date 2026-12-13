import { z } from "zod";

import { sourceSchema, type Source } from "@/lib/schemas/plan";

/**
 * These schemas are converted to JSON Schema and sent to Gemini as
 * `responseSchema`, so they may only use constructs zod can represent there:
 * objects, arrays, strings, numbers, booleans, enums, unions, nullable and
 * optional. `.transform()` and `.preprocess()` are NOT representable and make
 * the whole request throw, so all normalisation lives in
 * lib/enrichment/sanitize.ts instead.
 */

export const priceStatusSchema = z.enum(["found", "estimate", "na"]);
export type PriceStatus = z.infer<typeof priceStatusSchema>;

const nullableNumber = z.number().nullable();

/** A value the model may omit entirely. */
const optionalText = z.string().nullable().optional();
const optionalNumber = z.number().nullable().optional();
const optionalStringArray = z.array(z.string()).optional();
const optionalFareArray = z
  .array(z.object({ travelClass: z.string(), price: nullableNumber }))
  .optional();

/**
 * One hotel card. Every field the model can omit is optional, so a single
 * missing value cannot fail the section: the sanitizer turns a missing price into
 * `na`, drops an unusable item, and re-checks the honesty rules.
 */
export const hotelAiOptionSchema = z.object({
  tier: z.string(),
  name: z.string(),
  stars: optionalNumber,
  guestRating: optionalNumber,
  reviewCount: optionalNumber,
  area: optionalText,
  pricePerNight: optionalNumber,
  totalForStay: optionalNumber,
  priceStatus: z.string(),
  amenities: optionalStringArray,
  reviewHighlights: optionalStringArray,
  bookingUrl: optionalText,
  sourceName: optionalText,
  sourceUrl: optionalText,
  checkedAt: optionalText,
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
  direction: z.string(),
  mode: z.string(),
  name: z.string(),
  number: optionalText,
  operator: optionalText,
  busType: optionalText,
  airline: optionalText,
  departure: optionalText,
  arrival: optionalText,
  duration: optionalText,
  runsOn: optionalText,
  fare: optionalNumber,
  fares: optionalFareArray,
  bookingUrl: optionalText,
  sourceName: optionalText,
  sourceUrl: optionalText,
  checkedAt: optionalText,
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
  type: z.string(),
  area: optionalText,
  cuisine: optionalText,
  vegFriendly: z.string().optional(),
  famousFor: optionalStringArray,
  typicalPrice: optionalNumber,
  priceUnit: z.string().nullable().optional(),
  priceStatus: z.string().optional(),
  rating: optionalNumber,
  mapsLink: optionalText,
  sourceName: optionalText,
  sourceUrl: optionalText,
  checkedAt: optionalText,
});

export const foodDaySchema = z.object({
  day: z.number().int(),
  breakfast: foodPlaceSchema.nullable().optional(),
  lunch: foodPlaceSchema.nullable().optional(),
  dinner: foodPlaceSchema.nullable().optional(),
  snacks: foodPlaceSchema.nullable().optional(),
});

export const foodAiCandidateSchema = z.object({
  name: z.string(),
  area: optionalText,
  cuisine: optionalText,
  priceLocal: optionalNumber,
  currency: optionalText,
  priceUnit: z.string().optional(),
  sourceIndex: z.number().int().optional(),
  signatureDishes: optionalStringArray,
  dietaryTags: optionalStringArray,
});

export const foodContentSchema = z.object({
  mustTry: z.array(z.string()).optional(),
  candidates: z.array(foodAiCandidateSchema).optional(),
  days: z.array(foodDaySchema).optional(),
});

export const foodResultSchema = foodContentSchema.extend({
  sources: z.array(sourceSchema),
  checkedAt: z.string(),
  note: z.string().nullable(),
});

/**
 * One combined schema for all three enrichment sections.
 *
 * Sections are still validated one by one in lib/enrichment/sanitize.ts: this is
 * only the wire shape that Gemini has to answer.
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
    country: z.string().trim().max(120).optional(),
    currency: z.string().trim().length(3).optional(),
    isForeign: z.boolean().optional(),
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
    /** Used only for the cache key and hotel search phrasing, never stored. */
    budgetStyle: z.string().optional(),
    /** True/false for the age rule without sending the whole health block. */
    ageRule: z.enum(["kids", "seniors", "adults"]).optional(),
    /**
     * Food names the plan already holds (Places results), so the deterministic
     * fallback can reuse them instead of naming a restaurant itself.
     */
    foodNames: z.array(z.string().trim().max(120)).max(40).optional(),
    /**
     * Places food results, used to ground the food section in real places the
     * plan already chose. Only names/area/type are sent; no Places payload.
     */
    foodPlaces: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(120),
          placeId: z.string().max(200).nullable().optional(),
          area: z.string().max(200).nullable().optional(),
          cuisine: z.string().max(80).nullable().optional(),
        }),
      )
      .max(40)
      .optional(),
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

/**
 * The card shapes the UI and the routes consume. The sanitizer always fills
 * every field, so a caller never guards for `undefined`.
 *
 * These mirror lib/enrichment/sanitize.ts; they live here so the UI can import
 * them without depending on the engine.
 */
export type CleanHotel = {
  tier: "Budget" | "Best value" | "Comfort";
  name: string;
  stars: number | null;
  guestRating: number | null;
  reviewCount: number | null;
  area: string | null;
  pricePerNight: number | null;
  totalForStay: number | null;
  priceStatus: "found" | "estimate" | "na";
  amenities: string[];
  reviewHighlights: string[];
  bookingUrl: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  checkedAt: string | null;
  mmtHotelId?: string | null;
  taxesAndFees?: number | null;
  bookingUrlKind?: "hotel" | "search";
  priceSource?: "browser" | "search";
  ratingScale?: number | null;
  ratingLabel?: string | null;
};

export type CleanTransport = {
  direction: "outbound" | "return";
  mode: "Train" | "Bus" | "Flight";
  name: string;
  number: string | null;
  operator: string | null;
  busType: string | null;
  airline: string | null;
  departure: string | null;
  arrival: string | null;
  duration: string | null;
  runsOn: string | null;
  fare: number | null;
  fares: { travelClass: string; price: number | null }[];
  bookingUrl: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  checkedAt: string | null;
};

export type CleanFoodPlace = {
  name: string;
  type: string;
  area: string | null;
  cuisine: string | null;
  vegFriendly: "yes" | "no" | "unknown";
  famousFor: string[];
  typicalPrice: number | null;
  priceUnit: "per dish" | "per person" | "for two" | null;
  priceStatus: "found" | "estimate" | "na";
  rating: number | null;
  mapsLink: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  checkedAt: string | null;
  priceLocal?: number | null;
  priceLocalMax?: number | null;
  priceInr?: number | null;
  priceInrMax?: number | null;
  currency?: string | null;
  priceLevel?: string | null;
  ratingCount?: number | null;
  source?: "google_places" | "tavily" | "general";
  placeId?: string | null;
  rateSource?: "live" | "static" | null;
  rateAsOf?: string | null;
  tags?: string[];
};

export type CleanFoodDay = {
  day: number;
  breakfast: CleanFoodPlace | null;
  lunch: CleanFoodPlace | null;
  dinner: CleanFoodPlace | null;
  snacks: CleanFoodPlace | null;
};

export type CleanFoodCandidate = {
  name: string;
  area: string | null;
  cuisine: string | null;
  priceLocal: number | null;
  currency: string | null;
  priceUnit: "per_person" | "per_dish" | "for_two" | "unknown";
  sourceIndex: number | null;
  signatureDishes: string[];
  dietaryTags: string[];
  sourceName: string | null;
  sourceUrl: string | null;
  checkedAt: string | null;
};

export type HotelOption = z.infer<typeof hotelOptionSchema> & CleanHotel;
export type HotelsResult = {
  options: CleanHotel[];
  sources: Source[];
  checkedAt: string;
  note: string | null;
};
export type TransportOption = z.infer<typeof transportOptionSchema> & CleanTransport;
export type TransportResult = {
  options: CleanTransport[];
  sources: Source[];
  checkedAt: string;
  note: string | null;
};
export type FoodPlace = z.infer<typeof foodPlaceSchema> & CleanFoodPlace;
export type FoodDay = CleanFoodDay;
export type FoodResult = {
  mustTry: string[];
  days: CleanFoodDay[];
  sources: Source[];
  checkedAt: string;
  note: string | null;
};
export type EnrichmentRequest = z.infer<typeof enrichmentRequestSchema>;
