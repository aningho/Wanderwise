import { z } from "zod";

/**
 * AI output schemas use `.nullable()` for optional values.
 * Structured output works best when every field is required, so
 * "optional" means "must be present but may be null".
 */

export const sourceSchema = z.object({
  title: z.string(),
  url: z.string(),
});

export const moneySchema = z.object({
  amount: z.number(),
  currency: z.string(),
  kind: z.enum(["verified", "estimate"]),
});

const nullableString = z.string().nullable();
const nullableNumber = z.number().nullable();

export const destinationInfoSchema = z.object({
  name: z.string(),
  region: z.string(),
  country: z.string(),
  lat: nullableNumber,
  lng: nullableNumber,
  summary: z.string(),
  whyChosen: z.string(),
});

export const alternativeSchema = z.object({
  place: z.string(),
  why: z.string(),
  cost: moneySchema.nullable(),
});

export const itineraryItemSchema = z.object({
  id: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  place: z.string(),
  type: z.enum(["attraction", "food", "stay", "transport", "rest"]),
  city: z.string().nullable().optional(),
  lat: nullableNumber,
  lng: nullableNumber,
  travelTimeToNext: nullableString,
  transportMode: nullableString,
  cost: moneySchema,
  opensAt: nullableString.optional(),
  closesAt: nullableString.optional(),
  closedDays: z.array(z.string()).optional(),
  hoursStatus: z.enum(["found", "unknown"]).optional(),
  hoursSource: nullableString.optional(),
  ticketCost: moneySchema.nullable().optional(),
  tip: z.string(),
  alternatives: z.array(alternativeSchema),
});

export const dayPlanSchema = z.object({
  day: z.number().int(),
  date: nullableString,
  city: z.string().nullable().optional(),
  title: z.string(),
  summary: z.string(),
  items: z.array(itineraryItemSchema),
});

export const planStopSchema = z.object({
  city: z.string(),
  country: nullableString,
  nights: z.number().int(),
  startDate: nullableString,
  endDate: nullableString,
  lat: nullableNumber,
  lng: nullableNumber,
});

export const exchangeRateSchema = z.object({
  country: z.string(),
  currency: z.string(),
  /** INR per one unit of the foreign currency. */
  rateToInr: z.number(),
  date: z.string(),
  source: z.string(),
});

export const planLegSchema = z.object({
  from: z.string(),
  to: z.string(),
  mode: z.string(),
  duration: z.string(),
  cost: moneySchema,
  date: nullableString,
  source: nullableString,
});

export const transportLegSchema = z.object({
  mode: z.string(),
  duration: z.string(),
  cost: moneySchema,
  notes: z.string(),
});

export const localTransportDaySchema = z.object({
  day: z.number().int(),
  mode: z.string(),
  notes: z.string(),
  cost: moneySchema,
});

export const planTransportSchema = z.object({
  toDestination: transportLegSchema,
  fromDestination: transportLegSchema,
  local: z.array(localTransportDaySchema),
});

export const accommodationSchema = z.object({
  name: z.string(),
  area: z.string(),
  style: z.string(),
  pricePerNight: moneySchema,
  why: z.string(),
});

export const foodDaySchema = z.object({
  day: z.number().int(),
  breakfast: z.string(),
  lunch: z.string(),
  dinner: z.string(),
  snacks: z.string(),
  mustTry: z.array(z.string()),
  mealCost: moneySchema,
  flags: z.array(z.string()),
  backup: z.string(),
});

export const budgetLineSchema = z.object({
  category: z.string(),
  perPerson: moneySchema,
  groupTotal: moneySchema,
});

export const budgetSchema = z.object({
  style: z.string(),
  currency: z.string(),
  lines: z.array(budgetLineSchema),
  totalPerPerson: moneySchema,
  totalGroup: moneySchema,
  emergencyReserve: moneySchema,
  target: nullableNumber,
  targetMode: z.enum(["per_person", "total"]).nullable(),
  status: z.enum(["within", "over", "none"]),
  overBy: moneySchema.nullable(),
  cutCosts: z.array(z.string()),
});

export const safetyInfoSchema = z.object({
  weather: z.array(z.string()),
  hazards: z.array(z.string()),
  advisories: z.array(z.string()),
  activityRisks: z.array(z.string()),
  health: z.array(z.string()),
  localLaws: z.array(z.string()),
  emergencyNumbers: z.array(
    z.object({
      label: z.string(),
      number: z.string(),
    }),
  ),
  lastUpdated: z.string(),
  sources: z.array(sourceSchema),
});

export const checklistItemSchema = z.object({
  item: z.string(),
  required: z.boolean(),
  note: z.string(),
});

export const backupPlanSchema = z.object({
  scenario: z.string(),
  plan: z.string(),
});

export const mapPinSchema = z.object({
  name: z.string(),
  lat: z.number(),
  lng: z.number(),
  day: nullableNumber,
});

export const tripFactsSchema = z.object({
  startDate: nullableString,
  endDate: nullableString,
  days: z.number().int(),
  travellers: z.number().int(),
  tripType: z.string(),
});

export const tripPlanContentSchema = z.object({
  destination: destinationInfoSchema,
  assumptions: z.array(z.string()),
  facts: tripFactsSchema,
  stops: z.array(planStopSchema).optional(),
  legs: z.array(planLegSchema).optional(),
  exchangeRates: z.array(exchangeRateSchema).optional(),
  days: z.array(dayPlanSchema),
  transport: planTransportSchema,
  accommodation: z.array(accommodationSchema),
  food: z.object({
    perDay: z.array(foodDaySchema),
    dietaryNotes: z.array(z.string()),
  }),
  budget: budgetSchema,
  safety: safetyInfoSchema,
  documents: z.object({
    checklist: z.array(checklistItemSchema),
    visaNotes: z.string(),
  }),
  backupPlans: z.array(backupPlanSchema),
  map: z.object({
    center: z.object({ lat: z.number(), lng: z.number() }).nullable(),
    pins: z.array(mapPinSchema),
  }),
  sources: z.array(sourceSchema),
});

export const tripPlanSchema = tripPlanContentSchema.extend({
  id: z.string(),
  createdAt: z.string(),
});

export type Money = z.infer<typeof moneySchema>;
export type Source = z.infer<typeof sourceSchema>;
export type TripPlanContent = z.infer<typeof tripPlanContentSchema>;
export type TripPlan = z.infer<typeof tripPlanSchema>;
export type DayPlan = z.infer<typeof dayPlanSchema>;
export type ItineraryItem = z.infer<typeof itineraryItemSchema>;
export type PlanStop = z.infer<typeof planStopSchema>;
export type PlanLeg = z.infer<typeof planLegSchema>;
export type ExchangeRate = z.infer<typeof exchangeRateSchema>;
export type Budget = z.infer<typeof budgetSchema>;
export type BudgetLine = z.infer<typeof budgetLineSchema>;
export type SafetyInfo = z.infer<typeof safetyInfoSchema>;

export const recScoreSchema = z.object({
  budget: z.number(),
  time: z.number(),
  interests: z.number(),
  season: z.number(),
});

export const recommendationSchema = z.object({
  name: z.string(),
  region: z.string(),
  country: z.string(),
  pitch: z.string(),
  whySuitsYou: z.array(z.string()),
  estimatedCost: z.object({
    total: moneySchema,
    perPerson: moneySchema,
    lowTotal: moneySchema,
    highTotal: moneySchema,
    lowPerPerson: moneySchema,
    highPerPerson: moneySchema,
  }),
  travel: z.object({
    time: z.string(),
    bestMode: z.string(),
    notes: z.string(),
  }),
  weather: z.object({
    summary: z.string(),
    seasonFit: z.string(),
    sourceDate: z.string(),
  }),
  activities: z.array(z.string()),
  safetyNotes: z.array(z.string()),
  documents: z.array(z.string()),
  matchScore: z.number(),
  scoreBreakdown: recScoreSchema,
  lat: nullableNumber,
  lng: nullableNumber,
});

export const discoverContentSchema = z.object({
  recommendations: z.array(recommendationSchema).length(3),
  assumptions: z.array(z.string()),
  sources: z.array(sourceSchema),
});

export type Recommendation = z.infer<typeof recommendationSchema>;
export type DiscoverContent = z.infer<typeof discoverContentSchema>;
export type DiscoverResult = DiscoverContent & {
  generatedAt: string;
  mock: boolean;
};

export const whatIfRequestSchema = z
  .object({
    plan: tripPlanSchema,
    change: z.string().trim().min(1, "Describe the change").max(300),
  })
  .strict();

export type WhatIfRequest = z.infer<typeof whatIfRequestSchema>;

export const whatIfContentSchema = z.object({
  plan: tripPlanContentSchema,
  changed: z.array(z.string()),
  notes: z.string(),
  sources: z.array(sourceSchema),
});

export type WhatIfContent = z.infer<typeof whatIfContentSchema>;

export const safetyReportSchema = z.object({
  destination: z.string(),
  overview: z.string(),
  currentWeather: z.array(z.string()),
  advisories: z.array(z.string()),
  health: z.array(z.string()),
  localLaws: z.array(z.string()),
  emergencyNumbers: z.array(
    z.object({
      label: z.string(),
      number: z.string(),
    }),
  ),
  lastUpdated: z.string(),
  sources: z.array(sourceSchema),
});

export type SafetyReport = z.infer<typeof safetyReportSchema>;
