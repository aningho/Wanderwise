import { z } from "zod";

import {
  dayPlanSchema,
  planLegSchema,
  planStopSchema,
  tripPlanContentSchema,
  tripPlanSchema,
} from "@/lib/schemas/plan";
import { tripRequestSchema } from "@/lib/schemas/tripRequest";

/**
 * The first multi-city call is deliberately small. Gemini only decides the
 * route, nights and rough intercity legs; the day-by-day calls come later.
 */
export const planSkeletonSchema = z.object({
  stops: z.array(planStopSchema).min(2).max(6),
  legs: z.array(planLegSchema),
  assumptions: z.array(z.string()),
});

export type PlanSkeleton = z.infer<typeof planSkeletonSchema>;

/**
 * One city returns only itinerary days. Dates and global day numbers are
 * assigned by the server so parallel calls cannot disagree about them.
 */
export const cityDaysSchema = z.object({
  days: z.array(dayPlanSchema).min(1).max(21),
});

export type CityDays = z.infer<typeof cityDaysSchema>;

/**
 * Everything except the itinerary. Keeping this separate lets the per-city
 * calls run in parallel with the soft parts of the plan.
 */
export const multiCityMetaSchema = tripPlanContentSchema.omit({
  days: true,
  stops: true,
  legs: true,
});

export type MultiCityMeta = z.infer<typeof multiCityMetaSchema>;

export const tripIdeaSchema = z.object({
  title: z.string(),
  stops: z
    .array(
      z.object({
        city: z.string(),
        country: z.string().nullable(),
        nights: z.number().int().min(1).max(21),
      }),
    )
    .min(2)
    .max(3),
  reason: z.string(),
  costLow: z.number(),
  costHigh: z.number(),
  mainTransport: z.string(),
  visaNote: z.string().nullable(),
});

export const tripIdeasResponseSchema = z.object({
  ideas: z.array(tripIdeaSchema).length(3),
  assumptions: z.array(z.string()),
  sources: z.array(z.object({ title: z.string(), url: z.string() })),
});

export type TripIdea = z.infer<typeof tripIdeaSchema>;
export type TripIdeasResponse = z.infer<typeof tripIdeasResponseSchema>;

export const ideasRequestSchema = z
  .object({
    request: tripRequestSchema,
    plan: tripPlanSchema,
  })
  .strict();

