import { z } from "zod";

export const extraKindSchema = z.enum([
  "sunrise",
  "sunset",
  "mall",
  "market",
  "nightlife",
  "night_market",
  "family_night",
]);

export const dayAvailabilitySchema = z.enum(["full", "arrival", "departure"]);

export const dayExtraSchema = z.object({
  kind: extraKindSchema,
  reason: z.string().max(160),
});

export const dayShapeSchema = z.object({
  day: z.number().int(),
  availability: dayAvailabilitySchema,
  touristPlaces: z.number().int(),
  extras: z.array(dayExtraSchema).max(6),
});

export const tripShapeSchema = z.object({
  days: z.array(dayShapeSchema),
  notes: z.string().max(400),
});

export type TripShapeModel = z.infer<typeof tripShapeSchema>;

const localizedTextSchema = z
  .object({
    text: z.string(),
    languageCode: z.string().optional(),
  })
  .passthrough();

const openingHoursSchema = z
  .object({
    weekdayDescriptions: z.array(z.string()).optional(),
    openNow: z.boolean().optional(),
  })
  .passthrough();

const googleMoneySchema = z
  .object({
    currencyCode: z.string(),
    units: z.union([z.string(), z.number()]).optional(),
    nanos: z.number().optional(),
  })
  .passthrough();

const googlePriceRangeSchema = z
  .object({
    startPrice: googleMoneySchema.optional(),
    endPrice: googleMoneySchema.optional(),
  })
  .passthrough();

export const googlePlaceSchema = z
  .object({
    id: z.string(),
    displayName: localizedTextSchema,
    rating: z.number().optional(),
    userRatingCount: z.number().int().optional(),
    formattedAddress: z.string().optional(),
    types: z.array(z.string()).optional(),
    primaryType: z.string().optional(),
    businessStatus: z.string().optional(),
    location: z
      .object({ latitude: z.number(), longitude: z.number() })
      .optional(),
    regularOpeningHours: openingHoursSchema.optional(),
    priceLevel: z.string().optional(),
    priceRange: googlePriceRangeSchema.optional(),
  })
  .passthrough();

export const googleTextSearchSchema = z
  .object({
    places: z.array(googlePlaceSchema).optional(),
    nextPageToken: z.string().optional(),
  })
  .passthrough();

export const googleErrorSchema = z
  .object({
    error: z
      .object({
        code: z.number().optional(),
        message: z.string().optional(),
        status: z.string().optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

export type GooglePlace = z.infer<typeof googlePlaceSchema>;
export type GoogleTextSearchResponse = z.infer<typeof googleTextSearchSchema>;
