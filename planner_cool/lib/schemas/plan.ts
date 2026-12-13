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

export const placeSourceSchema = z.enum(["google_places", "ai"]);

export const planPlaceSchema = z.object({
  placeId: z.string(),
  name: z.string(),
  rank: z.number().int().nullable(),
  reviewsCount: z.number().int().nullable(),
  rating: z.number().nullable(),
  address: z.string(),
  source: placeSourceSchema,
  generic: z.boolean(),
  tier: z.enum(["anchor", "gem"]).optional(),
});

export type PlanPlace = z.infer<typeof planPlaceSchema>;
export type PlaceSource = z.infer<typeof placeSourceSchema>;

export const travelSourceSchema = z.enum(["osrm", "estimate"]);

export const itineraryItemSchema = z.object({
  id: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  place: z.string(),
  type: z.enum(["attraction", "food", "stay", "transport", "rest", "travel"]),
  /**
   * One or two sentences about this stop. Optional: plans saved before this
   * field existed, and degraded plans, legitimately have none.
   */
  description: z.string().optional(),
  lat: nullableNumber,
  lng: nullableNumber,
  travelTimeToNext: nullableString,
  transportMode: nullableString,
  cost: moneySchema,
  tip: z.string(),
  alternatives: z.array(alternativeSchema),
  placeId: z.string().optional(),
  generic: z.boolean().optional(),
  rank: z.number().int().nullable().optional(),
  reviewsCount: z.number().int().nullable().optional(),
  rating: z.number().nullable().optional(),
  source: placeSourceSchema.optional(),
  orderIndex: z.number().int().optional(),
  fromId: z.string().optional(),
  toId: z.string().optional(),
  minutes: z.number().optional(),
  mode: z.enum(["drive"]).optional(),
  travelSource: travelSourceSchema.optional(),
  tier: z.enum(["anchor", "gem"]).optional(),
});

export const routingSchema = z.object({
  source: z.enum(["osrm", "mixed", "estimate"]),
  timeFactor: z.number(),
  matrix: z.object({
    ids: z.array(z.string()),
    minutes: z.array(z.array(z.number())),
  }),
  generatedAt: z.string(),
});

export const itineraryItemTypeSchema = itineraryItemSchema.shape.type;

export const dayPlanSchema = z.object({
  day: z.number().int(),
  date: nullableString,
  title: z.string(),
  summary: z.string(),
  items: z.array(itineraryItemSchema),
  dayTravelMinutes: z.number().optional(),
  city: z.string().optional(),
});

export const circuitCitySchema = z.object({
  name: z.string(),
  nights: z.number().int(),
  role: z.enum(["hub", "culture", "nature", "coast", "village"]),
  airport: z.string().nullable(),
  countryIso2: z.string(),
});

export const circuitSchema = z.object({
  cities: z.array(circuitCitySchema),
  arrival: z.string(),
  departure: z.string(),
  openJaw: z.boolean(),
  totalIntercityMinutes: z.number(),
});

export const homeFlightSchema = z.object({
  from: z.string(),
  to: z.string(),
  fromIata: z.string().nullable(),
  toIata: z.string().nullable(),
  status: z.enum(["found", "na"]),
  fareInr: z.number().nullable(),
  link: z.string(),
  note: z.string().nullable(),
});

export const homeFlightsSchema = z.object({
  outbound: homeFlightSchema,
  inbound: homeFlightSchema,
  note: z.string().nullable(),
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
  priceStatus: z.enum(["found", "estimate", "na"]).optional(),
  /** "Calculating…" while a live section is still loading. */
  note: z.string().optional(),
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

export const placeSourcesSchema = z.object({
  google_places: z.number().int(),
  ai: z.number().int(),
});

export const placesFallbackSchema = z.enum(["none", "partial", "full"]);

export const tripPlanContentSchema = z.object({
  destination: destinationInfoSchema,
  circuit: circuitSchema.optional(),
  intercityLegs: z.array(
    z.object({
      from: z.string(),
      to: z.string(),
      fromCoords: z.object({ lat: z.number(), lng: z.number() }),
      toCoords: z.object({ lat: z.number(), lng: z.number() }),
      distanceKm: z.number(),
      region: z
        .enum(["WE", "EE", "EA", "SEA", "ME", "NA", "OC", "LA", "SA", "AF"])
        .optional(),
      options: z.array(
        z.object({
          mode: z.enum(["train", "coach", "flight", "drive", "ferry"]),
          durationMinutes: z.number(),
          transfers: z.number().optional(),
          operators: z.array(z.string()).optional(),
          fare: z
            .object({
              minInr: z.number(),
              maxInr: z.number(),
              localMin: z.number().optional(),
              localMax: z.number().optional(),
              currency: z.string().optional(),
            })
            .optional(),
          fareStatus: z.enum(["found", "estimate", "na"]),
          source: z.enum(["transitous", "db", "estimator"]),
          links: z.object({
            googleMaps: z.string(),
            rome2rio: z.string(),
            operator: z.array(z.string()).optional(),
            flights: z.string().optional(),
          }),
          checkedAt: z.string(),
        }),
      ),
      chosenMode: z.enum(["train", "coach", "flight", "drive", "ferry"]),
    }),
  ).optional(),
  homeFlights: homeFlightsSchema.optional(),
  assumptions: z.array(z.string()),
  facts: tripFactsSchema,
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
  placePool: z.array(planPlaceSchema).optional(),
  placeSources: placeSourcesSchema.optional(),
  placesRequestsUsed: z.number().int().optional(),
  placesFoodRequests: z.number().int().optional(),
  placesFallback: placesFallbackSchema.optional(),
});

export const tripPlanSchema = tripPlanContentSchema.extend({
  id: z.string(),
  createdAt: z.string(),
  routing: routingSchema.optional(),
  /**
   * True when the plan was produced without a model (template text). The UI
   * shows a notice and offers to enhance the descriptions later, reusing the
   * saved places and travel matrix.
   */
  degraded: z.boolean().optional(),
  /**
   * The enrichment that was loaded for this trip, saved so reopening it never
   * costs another request. Loose on purpose: it is a cache of another module's
   * output, and a schema change there must not invalidate a whole saved trip.
   * Only stored when at least one section is usable.
   */
  enrichment: z
    .object({
      hotels: z.array(z.looseObject({})).optional(),
      transport: z.array(z.looseObject({})).optional(),
      food: z
        .object({
          mustTry: z.array(z.string()),
          days: z.array(z.looseObject({})),
        })
        .optional(),
      checkedAt: z.string(),
      fallback: z.boolean().optional(),
      /**
       * The deterministic recommended pick. The budget used the same option, so
       * the card and the budget line always agree.
       */
      selection: z
        .object({
          hotelIndex: z.number().int().nullable().optional(),
          outboundIndex: z.number().int().nullable().optional(),
          returnIndex: z.number().int().nullable().optional(),
          budgetAdjusted: z.boolean().optional(),
          hotelReason: z.string().nullable().optional(),
          transportReason: z.string().nullable().optional(),
        })
        .passthrough()
        .optional(),
      /** Per-section status/source as delivered by the stream. */
      sections: z.record(z.string(), z.looseObject({})).optional(),
    })
    .optional(),
});

export type Money = z.infer<typeof moneySchema>;
export type Source = z.infer<typeof sourceSchema>;
export type TripPlanContent = z.infer<typeof tripPlanContentSchema>;
export type TripPlan = z.infer<typeof tripPlanSchema>;
export type DayPlan = z.infer<typeof dayPlanSchema>;
export type ItineraryItem = z.infer<typeof itineraryItemSchema>;
export type Budget = z.infer<typeof budgetSchema>;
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
