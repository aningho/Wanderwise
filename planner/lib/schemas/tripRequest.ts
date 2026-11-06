import { z } from "zod";

import {
  ACCOMMODATION,
  ADVENTURE_LEVELS,
  AGE_GROUPS,
  ALL_INTERESTS,
  BUDGET_STYLES,
  DIETARY_RESTRICTIONS,
  FOOD_PREFERENCES,
  LOCAL_TRANSPORT,
  MEDICAL_CONDITIONS,
  NATIONALITIES,
  PACES,
  TRAVEL_MODES,
  TRAVEL_TYPES,
  VISA_OPTIONS,
} from "@/lib/constants";

const optionalText = (max: number) => z.string().trim().max(max).optional();
const optionalDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a YYYY-MM-DD date")
  .optional();

export const tripStopSchema = z
  .object({
    city: z.string().trim().min(1).max(120),
    country: z.string().trim().max(120).optional(),
    nights: z.number().int().min(0).max(21).optional(),
  })
  .strict();

export type TripStop = z.infer<typeof tripStopSchema>;

export const tripRequestSchema = z
  .object({
    mode: z.enum(["plan", "discover", "surprise"]).optional(),
    from: optionalText(120),
    to: optionalText(120),
    startDate: optionalDate,
    endDate: optionalDate,
    days: z.number().int().min(1).max(21).optional(),
    travelType: z.enum(TRAVEL_TYPES).optional(),
    stops: z.array(tripStopSchema).max(6).optional(),
    autoOrderStops: z.boolean().optional(),
    strictBudget: z.boolean().optional(),
    people: z.number().int().min(1).max(30).optional(),
    budget: z.number().min(0).max(1_000_000_000).optional(),
    budgetMode: z.enum(["per_person", "total"]).optional(),
    travelModes: z.array(z.enum(TRAVEL_MODES)).max(6).optional(),
    localTransport: z.array(z.enum(LOCAL_TRANSPORT)).max(7).optional(),
    interests: z.array(z.enum(ALL_INTERESTS)).max(20).optional(),
    pace: z.enum(PACES).optional(),
    adventure: z.enum(ADVENTURE_LEVELS).optional(),
    accommodation: z.array(z.enum(ACCOMMODATION)).max(7).optional(),
    foodPreference: z.enum(FOOD_PREFERENCES).optional(),
    specialInterests: optionalText(500),
    health: z
      .object({
        allergies: optionalText(200),
        dietaryRestrictions: z.enum(DIETARY_RESTRICTIONS).optional(),
        medicalConditions: z.array(z.enum(MEDICAL_CONDITIONS)).max(5).optional(),
        ageGroups: z.array(z.enum(AGE_GROUPS)).max(6).optional(),
        swimmingAbility: z.enum(["Yes", "No"]).optional(),
        travelInsurance: z.enum(["Yes", "No"]).optional(),
      })
      .strict()
      .optional(),
    documents: z
      .object({
        passportHolder: z.enum(["Yes", "No"]).optional(),
        passportValidTill: optionalDate,
        visaRequired: z.enum(VISA_OPTIONS).optional(),
        nationality: z.enum(NATIONALITIES).optional(),
      })
      .strict()
      .optional(),
    extras: z
      .object({
        withKids: z.boolean().optional(),
        withSeniors: z.boolean().optional(),
        offbeat: z.boolean().optional(),
        avoidCrowds: z.boolean().optional(),
        ecoFriendly: z.boolean().optional(),
        budgetTipsOnly: z.boolean().optional(),
      })
      .strict()
      .optional(),
    uniqueTrip: optionalText(500),
    unusualness: z.number().int().min(0).max(100).optional(),
    budgetStyle: z.enum(BUDGET_STYLES).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (!value.stops?.length) return;
    if (value.stops.length < 2) {
      ctx.addIssue({
        code: "custom",
        path: ["stops"],
        message: "Add at least two stops for a multi-city trip",
      });
    }
    for (let index = 1; index < value.stops.length; index += 1) {
      if (
        value.stops[index].city.trim().toLowerCase() ===
        value.stops[index - 1].city.trim().toLowerCase()
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["stops", index, "city"],
          message: "Adjacent stops must be different",
        });
      }
    }
    const nights = value.stops.reduce((sum, stop) => sum + (stop.nights ?? 0), 0);
    if (value.days && nights > value.days) {
      ctx.addIssue({
        code: "custom",
        path: ["stops"],
        message: "Total nights cannot be more than the total days",
      });
    }
  });

export type TripRequest = z.infer<typeof tripRequestSchema>;

export const emptyTripRequest: TripRequest = {
  mode: "plan",
  travelType: "Round Trip",
  stops: [],
  autoOrderStops: true,
  strictBudget: false,
  people: 1,
  budgetMode: "total",
  travelModes: ["No preference"],
  localTransport: ["No preference"],
  interests: [],
  pace: "Balanced",
  adventure: "Balanced",
  accommodation: ["Any"],
  foodPreference: "No preference",
  health: {
    dietaryRestrictions: "Any",
    medicalConditions: ["None"],
    ageGroups: [],
  },
  documents: {
    passportHolder: "No",
    visaRequired: "Not Sure",
    nationality: "India",
  },
  extras: {
    withKids: false,
    withSeniors: false,
    offbeat: false,
    avoidCrowds: false,
    ecoFriendly: false,
    budgetTipsOnly: false,
  },
  unusualness: 50,
  budgetStyle: "Balanced",
};

export const destinationChoiceSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    region: z.string().trim().max(120).optional(),
    country: z.string().trim().max(120).optional(),
    pitch: z.string().trim().max(400).optional(),
  })
  .strict();

export type DestinationChoice = z.infer<typeof destinationChoiceSchema>;

export const discoverRequestSchema = z
  .object({
    request: tripRequestSchema,
    exclude: z.array(z.string().trim().max(120)).max(10).optional(),
    seed: z.number().int().optional(),
  })
  .strict();

export const planRequestSchema = z
  .object({
    request: tripRequestSchema,
    destination: destinationChoiceSchema.optional(),
    budgetStyle: z.enum(BUDGET_STYLES).optional(),
  })
  .strict();

export const safetyRequestSchema = z
  .object({
    destination: z.string().trim().min(1, "Tell us where you are going").max(120),
    startDate: optionalDate,
    endDate: optionalDate,
  })
  .strict();

export type DiscoverRequest = z.infer<typeof discoverRequestSchema>;
export type PlanRequest = z.infer<typeof planRequestSchema>;
export type SafetyRequest = z.infer<typeof safetyRequestSchema>;
