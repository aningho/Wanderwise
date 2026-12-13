import { randomUUID } from "node:crypto";

import { describeTargets, getTripTargets, type TripTargets } from "@/lib/ai/trip-targets";
import {
  prepareEnrichmentResearch,
  runCombinedEnrichment,
  type EnrichmentResearch,
  type EnrichmentResult,
} from "@/lib/ai/enrichment";
import { ITINERARY_PROMPT, TEXT_REPAIR_PROMPT } from "@/lib/ai/prompts/itinerary";
import { researchForPlan } from "@/lib/ai/research";
import type { ResearchResult } from "@/lib/search/tavily";
import { foodPriceStats, selectBudgetOptions, selectedHotelPrice, selectedTransportFare, type OptionSelection } from "@/lib/budget/select";
import {
  computeBudget,
  computationToBudget,
  type BudgetCategory,
  type BudgetComputation,
} from "@/lib/budget/compute";
import { money } from "@/lib/budget";
import { todayISO } from "@/lib/dates";
import {
  HOTEL_NIGHT_RANGE,
  MEAL_COST_RANGE,
  TRANSPORT_COST_RANGE,
  tierFor,
} from "@/lib/enrichment/fallback";
import { buildDegradedPlan } from "@/lib/itinerary/degraded-plan";
import { assembleDays, planShell, textByPlaceId } from "@/lib/itinerary/assemble";
import { compactTripInput, estimateCompactTokens } from "@/lib/itinerary/compact-input";
import { callLLM, gatewayCapacity } from "@/lib/llm/gateway";
import { createBudget } from "@/lib/llm/budget";
import { llmConfig } from "@/lib/llm/config";
import { fallbackNote, fillWithAi, missingCount } from "@/lib/places/ai-fallback";
import {
  buildPlannedDays,
  collectPlaces,
  countPlaceSources,
  fetchTouristFirstPage,
} from "@/lib/places/build-plan";
import {
  applyKnownPlaceMetadata,
  allowedStopsForDay,
  collectPlanPlaces,
  enforcePlaceStopRules,
  fillDayFromPlan,
  placePayloadFor,
  publicBackups,
} from "@/lib/places/plan-places";
import { ARRIVAL_DEPARTURE_CAPACITY, capacityForDay } from "@/lib/places/request-plan";
import { searchFoodPlaces } from "@/lib/places/food";
import { placesConfig } from "@/lib/places/env";
import { balanceDayTiers } from "@/lib/places/discovery";
import { resolveDestinationCountry, type CountryResolution } from "@/lib/geo/countries";
import { mealEstimateInr } from "@/lib/food/cost-index";
import type { FoodSearchResult } from "@/lib/food/types";
import { generateTripShape } from "@/lib/places/shape";
import type { PlannedDay, PlacePoolItem, TripShape } from "@/lib/places/types";
import { normalizePlanContent } from "@/lib/planNormalize";
import { applyDayRouting, type DayRoutingOutcome } from "@/lib/routing/day-routing";
import { applyRoutingToDays } from "@/lib/routing/integrate";
import { openingWindowFor, routingConfig } from "@/lib/routing/config";
import type { LatLng } from "@/lib/routing/types";
import type { CleanFoodDay, CleanHotel, CleanTransport, EnrichmentRequest } from "@/lib/schemas/enrichment";
import type { SectionStatus } from "@/lib/enrichment/sanitize";
import { itineraryTextSchema, ITINERARY_MAX_OUTPUT_TOKENS, REPAIR_MAX_OUTPUT_TOKENS, textGaps, textIsUsable, type ItineraryText } from "@/lib/schemas/itinerary-text";
import { tripPlanSchema, type DayPlan, type TripPlan, type TripPlanContent } from "@/lib/schemas/plan";
import type { DestinationChoice, TripRequest } from "@/lib/schemas/tripRequest";
import type { IntercityLeg } from "@/lib/transport/types";
import { findCountry } from "@/lib/geo/countries";
import { circuitCountryFor, generateCircuitPlan } from "@/lib/circuit/plan";

/** Stage names the UI can print while a plan is being built. */
export type PlanStageName = "places" | "routing" | "optimizing" | "writing" | "enriching";

export type SectionSource = "live" | "cache" | "fallback";

export type PlanSectionStatus = {
  status: SectionStatus;
  source: SectionSource;
};

export type PlanStreamEvent =
  | { type: "stage"; name: PlanStageName; status: "started" | "done" | "degraded"; detail?: string }
  | { type: "places"; pool: { total: number; google: number; ai: number; requests: number; cached: boolean } }
  | {
      type: "enrichment:stay";
      data: { options: CleanHotel[]; note: string | null; checkedAt: string | null };
      status: SectionStatus;
      source: SectionSource;
    }
  | {
      type: "enrichment:transport";
      data: { options: CleanTransport[]; note: string | null; checkedAt: string | null };
      status: SectionStatus;
      source: SectionSource;
    }
  | {
      type: "enrichment:food";
      data: { mustTry: string[]; days: CleanFoodDay[]; note: string | null; checkedAt: string | null };
      status: SectionStatus;
      source: SectionSource;
    }
  | {
      type: "circuit";
      cities: { name: string; nights: number; airport: string | null; role: string }[];
      arrival: string;
      departure: string;
      openJaw: boolean;
    }
  | { type: "intercity"; legs: IntercityLeg[] }
  | { type: "itinerary"; days: DayPlan[] }
  | { type: "budget"; budget: BudgetComputation }
  | { type: "done"; plan: TripPlan; meta: PlanMeta }
  | { type: "error"; error: string }
  | { type: "heartbeat" };

export type PlanMeta = {
  degraded: boolean;
  llmReason: string | null;
  model: string | null;
  cached: boolean;
  calls: {
    gemini: number;
    tavily: number;
    places: number;
    placesFood?: number;
    transitous?: number;
    osrm?: number;
  };
  currency?: { code: string; source: "live" | "static" | null; asOf: string | null } | null;
  cache: { itinerary: boolean; enrichment: boolean };
  sections: {
    stay: PlanSectionStatus;
    transport: PlanSectionStatus;
    food: PlanSectionStatus;
  };
  timings: Record<string, number>;
  timeToFirstSectionMs: number | null;
  fallbackReasons: string[];
};

export type GeneratePlanInput = {
  tripRequest: TripRequest;
  destination?: DestinationChoice;
  /** Places saved with this plan, used by regenerate/edit flows. */
  reusePlacePool?: PlacePoolItem[];
  signal?: AbortSignal;
  emit?: (event: PlanStreamEvent) => void;
};

export type GeneratePlanResult = {
  plan: TripPlan;
  meta: PlanMeta;
};

const DEFAULT_ENRICHMENT_WAIT_MS = 15_000;

function enrichmentWaitMs(): number {
  const raw = Number(process.env.PLAN_ENRICHMENT_WAIT_MS ?? DEFAULT_ENRICHMENT_WAIT_MS);
  return Number.isFinite(raw) ? Math.max(2_000, Math.min(60_000, raw)) : DEFAULT_ENRICHMENT_WAIT_MS;
}

function travelMinutesForDay(
  day: PlannedDay,
  coordById: Map<string, LatLng>,
  matrix: { ids: string[]; size: number; t: Float32Array } | null,
): { from: string; to: string; minutes: number }[] {
  if (!matrix) return [];
  const stops = day.places.filter((place) => coordById.has(place.placeId));
  const hops: { from: string; to: string; minutes: number }[] = [];
  for (let index = 0; index + 1 < stops.length; index += 1) {
    const from = matrix.ids.indexOf(stops[index].placeId);
    const to = matrix.ids.indexOf(stops[index + 1].placeId);
    if (from < 0 || to < 0) continue;
    const minutes = Math.round(matrix.t[from * matrix.size + to]);
    if (Number.isFinite(minutes) && minutes > 0) {
      hops.push({ from: stops[index].placeId, to: stops[index + 1].placeId, minutes });
    }
  }
  return hops;
}

function nightlifeRequested(request: {
  interests?: string[];
  specialInterests?: string;
  uniqueTrip?: string;
}): boolean {
  if ((request.interests ?? []).includes("Nightlife")) return true;
  return /\b(party|parties|bar|bars|pub|pubs|club|clubs|nightlife|clubbing|friends?|couple|honeymoon|bachelore?tte)\b/i.test(
    `${request.specialInterests ?? ""} ${request.uniqueTrip ?? ""}`,
  );
}

function startMinutesFor(availability: "full" | "arrival" | "departure", pace: string): number {
  if (availability === "arrival") return 11 * 60;
  if (pace === "Relaxed") return 9 * 60;
  if (pace === "Packed") return 7 * 60 + 30;
  return 8 * 60 + 30;
}

function dateForDay(start: string | undefined, day: number): string | null {
  if (!start) return null;
  const date = new Date(`${start}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  date.setUTCDate(date.getUTCDate() + day - 1);
  return date.toISOString().slice(0, 10);
}

function mergePlannedDays(primary: PlannedDay[], secondary: PlannedDay[]): PlannedDay[] {
  return primary.map((day) => {
    const extra = secondary.find((candidate) => candidate.day === day.day);
    if (!extra) return day;
    return { ...day, places: [...day.places, ...extra.places] };
  });
}

function mergeText(original: ItineraryText, repair: ItineraryText): ItineraryText {
  const repaired = new Map(repair.days.map((day) => [day.day, day]));
  return {
    ...original,
    days: original.days.map((day) => {
      const fixed = repaired.get(day.day);
      return fixed && textIsUsable({ ...original, days: [fixed] }) ? fixed : day;
    }),
  };
}

function finalizeRouting(input: {
  content: TripPlanContent;
  routingOutcome: DayRoutingOutcome;
  plannedDays: PlannedDay[];
  pace: string;
  config: ReturnType<typeof routingConfig>;
}): { content: TripPlanContent; travelTotal: number } {
  const { routingOutcome, content } = input;
  const matrix = routingOutcome.matrix;
  const routing = routingOutcome.routing;
  if (!matrix || !routing) return { content, travelTotal: 0 };

  const coordById = new Map<string, LatLng>();
  const openingHours = new Map<string, { opensAt: number | null; closesAt: number | null }>();
  const startMinutes = new Map<number, number>();

  for (const day of input.plannedDays) {
    for (const place of day.places) {
      if (place.location) coordById.set(place.placeId, place.location);
      openingHours.set(place.placeId, openingWindowFor(place.openingHours));
    }
    for (const extra of day.extras) {
      if (extra.place && extra.location) coordById.set(extra.place.placeId, extra.location);
    }
    const shaped = routingOutcome.optimised.find((candidate) => candidate.dayIndex === day.day - 1);
    startMinutes.set(
      day.day,
      shaped?.startMinutes ?? startMinutesFor(day.availability, input.pace),
    );
  }

  const result = applyRoutingToDays({
    days: content.days,
    optimised: routingOutcome.optimised,
    matrix,
    matrixSource: matrix.source,
    coordById,
    openingHours,
    startMinutes,
  });

  return {
    content: {
      ...content,
      days: result.days,
    },
    travelTotal: result.travelTotal,
  };
}

function destinationName(
  tripRequest: TripRequest,
  destination?: DestinationChoice,
): string {
  return destination?.name ?? tripRequest.to ?? "Your destination";
}

function enrichmentRequestForPlan(input: {
  tripRequest: TripRequest;
  destination?: DestinationChoice;
  targets: TripTargets;
  countryResolution: CountryResolution;
}): EnrichmentRequest | null {
  const name = destinationName(input.tripRequest, input.destination);
  if (!name || name === "Your destination") return null;

  const request = input.tripRequest;
  return {
    destination: name,
    from: request.from,
    country: input.countryResolution.countryName ?? undefined,
    currency: input.countryResolution.currency ?? undefined,
    isForeign: input.countryResolution.isForeign,
    days: input.targets.days,
    people: request.people ?? 1,
    budget: request.budget,
    budgetMode: request.budgetMode,
    startDate: request.startDate,
    endDate: request.endDate,
    travelType: request.travelType,
    travelModes: request.travelModes,
    accommodation: request.accommodation,
    foodPreference: request.foodPreference,
    dietaryRestriction: request.health?.dietaryRestrictions,
    allergies: request.health?.allergies,
    peopleWithKids: request.extras?.withKids,
    peopleWithSeniors: request.extras?.withSeniors,
    pace: input.targets.pace,
    interests: request.interests,
    budgetStyle: request.budgetStyle,
    ageRule: input.targets.ageRule,
    tripTargets: {
      foodPerFullDay: input.targets.food.perFullDay,
      foodTarget: input.targets.food.target,
      foodCandidateTarget: input.targets.food.candidateTarget,
      ageRule: input.targets.ageRule,
      sightsPerDayMin: input.targets.sights.perDay.min,
      sightsPerDayMax: input.targets.sights.perDay.max,
    },
  };
}

/** The date the source actually printed, or today when no item carries one. */
function enrichmentCheckedAt(result: EnrichmentResult): string {
  const hotelDate = result.data.hotels.items.find((item) => item.checkedAt)?.checkedAt;
  if (hotelDate) return hotelDate;
  const transportDate = result.data.transport.items.find((item) => item.checkedAt)?.checkedAt;
  if (transportDate) return transportDate;
  for (const day of result.data.food.items) {
    for (const place of [day.breakfast, day.lunch, day.dinner, day.snacks]) {
      if (place?.checkedAt) return place.checkedAt;
    }
  }
  return todayISO();
}

function sectionNote(
  kind: "hotels" | "transport" | "food",
  status: SectionStatus,
): string | null {
  if (status !== "degraded") return null;
  if (kind === "hotels") {
    return "Estimated from the trip's budget style; no live rate was available.";
  }
  if (kind === "transport") {
    return "Estimated fares for your travel mode; confirm with the operator.";
  }
  return "Local dish stops or reused place names; no new restaurant was confirmed.";
}

function sectionSource(input: {
  status: SectionStatus;
  cacheHit: boolean;
  /** The global flag is intentionally not used: a live section stays live even
   * when a different section needed the deterministic fallback. */
  fallback?: boolean;
}): SectionSource {
  if (input.cacheHit) return "cache";
  if (input.status === "degraded" || input.status === "failed") return "fallback";
  return "live";
}

function selectedHotelAccommodation(
  hotels: CleanHotel[],
  selection: OptionSelection,
  fallbackArea: string,
  tier: ReturnType<typeof tierFor>,
) {
  const hotel = selection.hotelIndex === null ? null : hotels[selection.hotelIndex];
  if (!hotel) return null;
  const range = HOTEL_NIGHT_RANGE[tier];
  const estimate = Math.round((range.low + range.high) / 2);
  return {
    name: hotel.name,
    area: hotel.area ?? fallbackArea,
    style: hotel.tier,
    pricePerNight: {
      amount: hotel.pricePerNight ?? estimate,
      currency: "INR",
      kind: hotel.priceStatus === "found" ? ("verified" as const) : ("estimate" as const),
    },
    why:
      hotel.reviewHighlights.join(" · ") ||
      (hotel.pricePerNight === null
        ? "No live nightly rate was found; this is a budget-style estimate. Confirm before booking."
        : hotel.sourceName
          ? `Selected from live results on ${hotel.sourceName}. Confirm before booking.`
          : "Selected from live results. Confirm the details before booking."),
  };
}

function selectedTransportLeg(
  options: CleanTransport[],
  index: number | null,
  tier: ReturnType<typeof tierFor>,
) {
  const option = index === null ? null : options[index];
  if (!option) return null;
  const mode = option.mode as keyof (typeof TRANSPORT_COST_RANGE)["mid"];
  const range = TRANSPORT_COST_RANGE[tier][mode] ?? TRANSPORT_COST_RANGE[tier].Train;
  const estimate = Math.round((range.low + range.high) / 2);
  return {
    mode: option.mode,
    duration: option.duration ?? "Check times with the operator",
    cost: {
      amount: option.fare ?? estimate,
      currency: "INR",
      kind: option.fare !== null ? ("verified" as const) : ("estimate" as const),
    },
    notes: `${option.name}${option.number ? ` (${option.number})` : ""}${
      option.fare === null ? " · estimated fare" : ""
    }${option.sourceName ? ` · ${option.sourceName}` : ""}`,
  };
}

function enrichmentFoodDays(
  days: CleanFoodDay[],
  fallbackDays: TripPlanContent["food"]["perDay"],
  dayCount: number,
  tier: ReturnType<typeof tierFor>,
) {
  const mealRange = MEAL_COST_RANGE[tier];
  // Three meals a day, per person. The budget multiplies this by travellers;
  // the food card is written per person.
  const fallbackMealCost = Math.round((mealRange.low + mealRange.high) / 2) * 3;
  if (!days.length) return fallbackDays;
  const baseDays: TripPlanContent["food"]["perDay"] = fallbackDays.length
    ? fallbackDays
    : Array.from({ length: dayCount }, (_, index) => ({
        day: index + 1,
        breakfast: "Breakfast",
        lunch: "Lunch",
        dinner: "Dinner",
        snacks: "Snacks",
        mustTry: [],
        mealCost: money(fallbackMealCost),
        flags: [],
        backup: "Ask your stay for a nearby option if the first choice is closed.",
      }));
  return baseDays.map((day) => {
    const live = days.find((candidate) => candidate.day === day.day);
    if (!live) return day;
    const prices = [live.breakfast, live.lunch, live.dinner, live.snacks]
      .map((place) => place?.typicalPrice)
      .filter((price): price is number => typeof price === "number" && price > 0);
    const mealCost = prices.length
      ? Math.round((prices.reduce((sum, price) => sum + price, 0) / prices.length) * 3)
      : day.mealCost.amount || fallbackMealCost;
    return {
      ...day,
      breakfast: live.breakfast?.name ?? day.breakfast,
      lunch: live.lunch?.name ?? day.lunch,
      dinner: live.dinner?.name ?? day.dinner,
      snacks: live.snacks?.name ?? day.snacks,
      mustTry: live.breakfast?.famousFor?.length ? live.breakfast.famousFor : day.mustTry,
      mealCost: money(mealCost, prices.length ? "verified" : "estimate"),
    };
  });
}

/**
 * The whole plan pipeline. Tavily starts at t0 without being awaited, Places and
 * routing run as they did, and the one combined enrichment call is launched as
 * soon as both Tavily and the Places pool are ready, while OSRM/optimizer are
 * still running. The one itinerary call waits for the optimizer.
 */
export async function generatePlan(input: GeneratePlanInput): Promise<GeneratePlanResult> {
  const startedAt = Date.now();
  const emit = input.emit ?? (() => {});
  const signal = input.signal;
  const tripRequest = input.tripRequest;
  const destination = input.destination;

  const hasStops = (tripRequest.stops?.length ?? 0) >= 2;
  if (hasStops || findCountry(tripRequest.to)) {
    const country = await circuitCountryFor(tripRequest);
    if (country && (hasStops || !destination?.country)) {
      const circuit = await generateCircuitPlan({
        tripRequest,
        country,
        emit,
        ...(signal ? { signal } : {}),
      });
      if (circuit) return circuit;
    }
  }

  const targets = getTripTargets(tripRequest);
  const config = llmConfig();
  const timings: Record<string, number> = {};
  const fallbackReasons: string[] = [];

  const mark = (name: string) => {
    timings[name] = Date.now() - startedAt;
  };

  // Plan generation and enrichment have separate budgets. The plan budget can
  // afford one itinerary call plus one repair; enrichment can afford exactly
  // one combined call. Their sum is the overall per-plan maximum.
  const itineraryBudget = createBudget(
    "plan-itinerary",
    Math.max(1, config.maxCallsPerPlan - config.maxEnrichmentCalls),
  );
  const enrichmentBudget = createBudget("plan-enrichment", config.maxEnrichmentCalls);

  function stage(name: PlanStageName, status: "started" | "done" | "degraded", detail?: string) {
    emit({ type: "stage", name, status, ...(detail ? { detail } : {}) });
  }

  // The caller may pass a saved pool through `reusePlan`. A reused plan skips
  // all live searches: edits must not pay for enrichment again.
  const reusablePool = input.reusePlacePool ?? [];
  const reusable = Boolean(destination && reusablePool.length >= targets.days);
  const initialCountryResolution = resolveDestinationCountry({
    destination: destinationName(tripRequest, destination),
    country: destination?.country ?? null,
  });
  let countryResolution = initialCountryResolution;
  let foodSearchPromise: Promise<FoodSearchResult> | null = null;

  // t0: Tavily starts immediately, without an await. Both the general research
  // and the three enrichment searches are started once and passed forward.
  const researchPromise =
    signal?.aborted || reusable
      ? Promise.resolve(null as ResearchResult | null)
      : researchForPlan(tripRequest, destination).catch((error) => {
          fallbackReasons.push(
            `research: ${error instanceof Error ? error.message : String(error)}`,
          );
          return null as ResearchResult | null;
        });

  let plannedDays: PlannedDay[] = [];
  let backups: PlacePoolItem[] = [];
  let requestsUsed = 0;
  let fallback: "none" | "partial" | "full" = "none";
  let shapeNotes: string | null = null;
  let shapeDays: TripShape["days"] = [];
  let reused = false;
  let poolCached = false;
  let enrichmentInput: EnrichmentRequest | null = null;
  let enrichmentResearchPromise: Promise<EnrichmentResearch> | null = null;

  const capacityPromise = signal?.aborted
    ? Promise.resolve({ degraded: true, soonestAt: null, available: [] })
    : gatewayCapacity(6_000);
  stage("places", "started");

  // t0: the traveller's budget is visible immediately. Every category is
  // pending, so the UI can print "Calculating…" instead of ₹0.
  let budgetState = computeBudget({
    request: tripRequest,
    targets,
    pending: ["stay", "transport", "food", "activities", "misc"],
  });
  emit({ type: "budget", budget: budgetState });

  if (!reusable && destination && !signal?.aborted) {
    const seedInput = enrichmentRequestForPlan({
      tripRequest,
      destination,
      targets,
      countryResolution: initialCountryResolution,
    });
    if (seedInput) {
      enrichmentResearchPromise = prepareEnrichmentResearch(seedInput);
      mark("tavily_started");
    }
  }

  if (destination && reusable) {
    reused = true;
    const reuseShape: TripShape = {
      days: Array.from({ length: targets.days }, (_, index) => {
        const day = index + 1;
        const availability =
          targets.days > 1 && day === 1
            ? "arrival"
            : targets.days > 1 && day === targets.days
              ? "departure"
              : "full";
        return { day, availability, touristPlaces: 0, extras: [] };
      }),
      notes: "Reused the places already saved with this plan.",
    };
    const pool: PlacePoolItem[] = reusablePool.map((place) => ({
      ...place,
      types: [],
      primaryType: null,
    }));
    const capacityForFullDay = capacityForDay({ availability: "full" }, targets.pace);
    const perDay = Math.max(1, targets.days > 0 ? Math.floor(pool.length / targets.days) : 1);
    const fullQuota = Math.max(1, Math.min(capacityForFullDay, perDay));
    const edgeQuota = Math.max(1, Math.min(ARRIVAL_DEPARTURE_CAPACITY, Math.min(2, perDay)));
    for (const day of reuseShape.days) {
      day.touristPlaces = day.availability === "full" ? fullQuota : edgeQuota;
    }
    const planned = buildPlannedDays(
      reuseShape,
      pool,
      new Map(),
      tripRequest.discoveryMode ?? "famous",
    );
    plannedDays = planned.days;
    shapeDays = reuseShape.days;
    backups = planned.backups;
    fallback = "none";
    stage("places", "done", "reused");
  } else if (destination && !signal?.aborted) {
    const collectBase = {
      request: tripRequest,
      destination,
      nightlifeAllowed: targets.lateNight.allowed && nightlifeRequested(tripRequest),
      ageRule: targets.ageRule,
      discoveryMode: tripRequest.discoveryMode ?? "famous",
      // Stops optional follow-up Places calls after a disconnect; in-flight
      // requests finish and populate the cache.
      shouldStop: () => Boolean(signal?.aborted),
    };
    const [shapeResult, firstPage] = await Promise.all([
      generateTripShape({
        destination: destination.name,
        days: targets.days,
        pace: targets.pace,
        interests: tripRequest.interests ?? [],
        ageGroups: tripRequest.health?.ageGroups ?? [],
        withKids: Boolean(tripRequest.extras?.withKids),
        withSeniors: Boolean(tripRequest.extras?.withSeniors),
        wantsNightlife: (tripRequest.interests ?? []).includes("Nightlife"),
        freeText: [tripRequest.specialInterests, tripRequest.uniqueTrip].filter(Boolean).join(" "),
        startDate: tripRequest.startDate ?? null,
        endDate: tripRequest.endDate ?? null,
        today: new Date().toISOString().slice(0, 10),
      }),
      fetchTouristFirstPage(collectBase),
    ]);
    poolCached = Boolean(firstPage.cached);
    shapeNotes = shapeResult.usedFallback ? shapeResult.notes : null;
    shapeDays = shapeResult.shape.days;

    const built = await collectPlaces({
      ...collectBase,
      shape: shapeResult.shape,
      prefetched: firstPage,
    });

    plannedDays = built.days;
    backups = built.backups;
    requestsUsed = built.stats.requestsUsed;
    fallback = built.stats.fallback;

    if (missingCount(built) > 0 && process.env.PLACES_FALLBACK !== "none") {
      const capacity = await capacityPromise;
      if (!capacity.degraded && !signal?.aborted) {
        const fill = await fillWithAi(built, tripRequest, destination, {
          research: await researchPromise,
          budget: itineraryBudget,
        });
        if (fill.places.length > 0) {
          const fillPlan = buildPlannedDays(shapeResult.shape, fill.places, new Map());
          plannedDays = mergePlannedDays(built.days, fillPlan.days);
          fallback = "partial";
        }
      }
    }

    const pool = built.pool ?? plannedDays.flatMap((day) => day.places);
    const addresses = [...pool, ...built.backups]
      .map((place) => place.address)
      .filter(Boolean);
    countryResolution = resolveDestinationCountry({
      destination: destination.name,
      country: destination.country ?? null,
      addresses,
    });
    enrichmentInput = enrichmentRequestForPlan({
      tripRequest,
      destination,
      targets,
      countryResolution,
    });
    foodSearchPromise = searchFoodPlaces({
      city: destination.name,
      country: countryResolution.countryName,
      iso2: countryResolution.iso2,
      currency: countryResolution.currency,
      foodDays: targets.days,
      foodPreference: tripRequest.foodPreference,
      dietaryRestriction: tripRequest.health?.dietaryRestrictions,
      allergies: tripRequest.health?.allergies,
      isForeign: countryResolution.isForeign,
      shouldStop: () => Boolean(signal?.aborted),
    }).catch((error) => ({
      candidates: [],
      requestsUsed: 0,
      mode: placesConfig().foodMode,
      issue: error instanceof Error ? error.message : "food search failed",
    }));

    stage("places", "done");
    emit({
      type: "places",
      pool: {
        total: pool.length,
        google: pool.filter((place) => place.source === "google_places").length,
        ai: pool.filter((place) => place.source === "ai").length,
        requests: requestsUsed,
        cached: poolCached,
      },
    });
    mark("places");
  } else {
    stage("places", "degraded", signal?.aborted ? "client disconnected" : "no destination");
    mark("places");
  }

  const hasRealPlaces = plannedDays.some((day) => day.places.length > 0);
  const googleAttempted = requestsUsed > 0;

  const capacity = await capacityPromise;
  const degraded = capacity.degraded;
  const llmReason = degraded ? "no_model_capacity" : null;

  // t2: enrichment starts while routing runs. Its result is emitted the moment
  // it validates, even if the optimizer is still working.
  // A mutable holder is used because the result is assigned inside a promise
  // callback; TypeScript's flow analysis would otherwise narrow the variable to
  // null at every later read.
  const enrichmentState: { result: EnrichmentResult | null } = { result: null };
  let enrichmentEmitted = false;
  let firstSectionAt: number | null = null;

  function applyEnrichment(result: EnrichmentResult) {
    enrichmentState.result = result;
    if (enrichmentEmitted) return;
    enrichmentEmitted = true;
    if (firstSectionAt === null) firstSectionAt = Date.now() - startedAt;

    const checkedAt = result.fallback ? null : enrichmentCheckedAt(result);
    const cacheHit = result.telemetry.cacheHit;
    const staySource = sectionSource({
      status: result.data.hotels.status,
      cacheHit,
      fallback: result.fallback,
    });
    const transportSource = sectionSource({
      status: result.data.transport.status,
      cacheHit,
      fallback: result.fallback,
    });
    const foodSource = sectionSource({
      status: result.data.food.status,
      cacheHit,
      fallback: result.fallback,
    });

    emit({
      type: "enrichment:stay",
      data: {
        options: result.data.hotels.items,
        note: sectionNote("hotels", result.data.hotels.status),
        checkedAt,
      },
      status: result.data.hotels.status,
      source: staySource,
    });
    emit({
      type: "enrichment:transport",
      data: {
        options: result.data.transport.items,
        note: sectionNote("transport", result.data.transport.status),
        checkedAt,
      },
      status: result.data.transport.status,
      source: transportSource,
    });
    emit({
      type: "enrichment:food",
      data: {
        mustTry: result.data.food.mustTry,
        days: result.data.food.items,
        note: sectionNote("food", result.data.food.status),
        checkedAt,
      },
      status: result.data.food.status,
      source: foodSource,
    });

    // Recompute the budget from exactly what arrived. Activities and misc are
    // still being calculated by the itinerary stage.
    budgetState = budgetFromEnrichment(result, tripRequest, targets, ["activities", "misc"]);
    emit({ type: "budget", budget: budgetState });
    mark("enrichment");
  }

  function budgetFromEnrichment(
    result: EnrichmentResult | null,
    request: TripRequest,
    tripTargets: TripTargets,
    pending: BudgetCategory[],
  ): BudgetComputation {
    const hotels = result?.data.hotels.items ?? [];
    const transport = result?.data.transport.items ?? [];
    const selection = selectBudgetOptions({ hotels, transport, request, targets: tripTargets });
    const hotel = selectedHotelPrice(hotels, selection);
    const fare = selectedTransportFare(transport, selection);
    const stats = result
      ? foodPriceStats(result.data.food.items)
      : { count: 0, medianInr: null, currency: null };
    const foundMeal = stats.count >= 3 ? stats.medianInr : null;
    const estimate = mealEstimateInr(
      countryResolution.iso2,
      request.budgetStyle,
      request.budgetStyle === "Budget-friendly",
    );
    return computeBudget({
      request,
      targets: tripTargets,
      enrichment: {
        hotelNightFound: hotel.price,
        hotelNightSource: hotel.source,
        transportFound: fare.fare,
        transportSource: fare.source,
        mealFound: foundMeal,
        mealSource: foundMeal !== null ? "food price median" : null,
        mealEstimate: foundMeal === null ? estimate.amount : null,
        mealEstimateSource: foundMeal === null ? `cost index (${estimate.asOf})` : null,
        hotelsMissing: !hotels.length,
        transportMissing: !transport.length,
        foodMissing: result ? result.data.food.items.length === 0 : true,
      },
      pending,
    });
  }

  let enrichmentPromise: Promise<EnrichmentResult | null> = Promise.resolve(null);
  if (enrichmentInput && !degraded && !signal?.aborted) {
    stage("enriching", "started");
    enrichmentPromise = (async () => {
      const prepared = enrichmentResearchPromise ? await enrichmentResearchPromise : undefined;
      if (signal?.aborted) return null;
      return runCombinedEnrichment(enrichmentInput as EnrichmentRequest, {
        budget: enrichmentBudget,
        research: prepared,
        foodSearch: foodSearchPromise ?? undefined,
      });
    })().catch((error) => {
      fallbackReasons.push(
        `enrichment: ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    });
    void enrichmentPromise.then((result) => {
      if (result) {
        applyEnrichment(result);
        stage("enriching", "done");
      } else {
        stage("enriching", "degraded");
      }
    });
  } else {
    stage(
      "enriching",
      "degraded",
      degraded ? "no model capacity" : reusable ? "reused plan" : "no destination",
    );
  }

  // ---- Routing and optimizer (deterministic; no Gemini) --------------------
  stage("routing", "started");
  stage("optimizing", "started");
  const routingStartedAt = Date.now();
  const routingOutcome = hasRealPlaces && !signal?.aborted
    ? await applyDayRouting({
        planned: plannedDays,
        shape: plannedDays.map((day) => {
          const shaped = shapeDays.find((candidate) => candidate.day === day.day);
          return {
            day: day.day,
            availability: day.availability,
            touristPlaces: shaped?.touristPlaces ?? day.places.length,
            startMinutes: startMinutesFor(day.availability, targets.pace),
          };
        }),
        interests: tripRequest.interests ?? [],
        pace: targets.pace,
      })
    : null;

  if (routingOutcome) {
    plannedDays = routingOutcome.days;

    const placedIds = new Set(
      plannedDays.flatMap((day) => [
        ...day.places.map((place) => place.placeId),
        ...day.extras.flatMap((extra) => (extra.place ? [extra.place.placeId] : [])),
      ]),
    );
    const droppedIds = new Set(routingOutcome.dropped.map((place) => place.id));

    const seenBackups = new Set<string>();
    backups = backups
      .filter((place) => {
        if (placedIds.has(place.placeId) || seenBackups.has(place.placeId)) return false;
        seenBackups.add(place.placeId);
        return true;
      })
      .sort((a, b) => {
        const aDropped = droppedIds.has(a.placeId) ? 0 : 1;
        const bDropped = droppedIds.has(b.placeId) ? 0 : 1;
        if (aDropped !== bDropped) return aDropped - bDropped;
        return (a.rank ?? Number.MAX_SAFE_INTEGER) - (b.rank ?? Number.MAX_SAFE_INTEGER);
      })
      .slice(0, 12);

    const routingLog = routingOutcome.log;
    console.info(
      `[routing] n=${routingLog.n} days=${routingLog.days} osrm=${routingLog.source} matrixMs=${routingLog.matrixMs} optMs=${routingLog.optMs} travelTotal=${routingLog.travelTotal} totalMs=${Date.now() - routingStartedAt}`,
    );
  }
  stage("routing", "done");
  stage("optimizing", "done");
  mark("routing");

  plannedDays = balanceDayTiers(
    plannedDays,
    tripRequest.discoveryMode ?? "famous",
  );

  const dates = new Map<number, string | null>();
  const travelByDay = new Map<number, { from: string; to: string; minutes: number }[]>();
  for (const day of plannedDays) {
    dates.set(day.day, dateForDay(tripRequest.startDate, day.day));
    if (routingOutcome?.coordById && routingOutcome.matrix) {
      travelByDay.set(
        day.day,
        travelMinutesForDay(day, routingOutcome.coordById, routingOutcome.matrix),
      );
    }
  }

  // ---- One itinerary call, text only -------------------------------------
  const compact = compactTripInput({
    plannedDays,
    targets,
    interests: tripRequest.interests ?? [],
    travelByDay,
    dates,
    notes: [
      shapeNotes ?? "",
      googleAttempted ? "" : "No Google Places results were available; stay general.",
      `Daily counts: ${describeTargets(targets).split("\n")[1] ?? ""}`.trim(),
    ].filter(Boolean),
  });

  let itineraryText: ItineraryText | null = null;
  let textMeta = {
    modelUsed: null as string | null,
    fromCache: false,
    degraded,
    reason: llmReason as string | null,
  };

  if (!degraded && plannedDays.some((day) => day.places.length > 0) && !signal?.aborted) {
    stage("writing", "started");
    const expected = new Map<number, string[]>(
      plannedDays.map((day) => [day.day, day.places.map((place) => place.placeId)]),
    );

    const result = await callLLM({
      task: "itinerary",
      schema: itineraryTextSchema,
      systemPrompt: ITINERARY_PROMPT,
      payload: compact,
      cacheInput: {
        placeIds: expected,
        pace: targets.pace,
        interests: (tripRequest.interests ?? []).slice().sort(),
        ageRule: targets.ageRule,
        dates,
        food: tripRequest.foodPreference ?? null,
        budget: tripRequest.budget ?? null,
      },
      maxOutputTokens: ITINERARY_MAX_OUTPUT_TOKENS,
      tokenEstimate: estimateCompactTokens(compact),
      budget: itineraryBudget,
      validate: textIsUsable,
    });

    textMeta = {
      modelUsed: result.modelUsed,
      fromCache: result.fromCache,
      degraded: result.degraded,
      reason: result.degradedReason,
    };

    if (!result.degraded) {
      itineraryText = result.data;

      const gaps = textGaps(result.data, expected);
      if (gaps.days.length && itineraryBudget.used < itineraryBudget.max) {
        const repair = await callLLM({
          task: "itinerary-repair",
          schema: itineraryTextSchema,
          systemPrompt: TEXT_REPAIR_PROMPT,
          payload: {
            instructions: gaps.instructions,
            days: compact.days.filter((day) => gaps.days.includes(day.day)),
            text: result.data.days.filter((day) => gaps.days.includes(day.day)),
          },
          cacheInput: { gapDays: gaps.days, placeIds: expected },
          maxOutputTokens: REPAIR_MAX_OUTPUT_TOKENS,
          tokenEstimate: 2_000,
          budget: itineraryBudget,
          validate: textIsUsable,
        });
        if (!repair.degraded) itineraryText = mergeText(result.data, repair.data);
      }
    }
    stage("writing", itineraryText ? "done" : "degraded");
    mark("writing");
  } else {
    stage("writing", "degraded", degraded ? "no model capacity" : "no places");
  }

  // ---- Assemble the plan: text from the model, everything else computed ---
  const text = itineraryText ? textByPlaceId(itineraryText.days) : new Map();
  const assembledDays = assembleDays({
    plannedDays,
    targets,
    text,
    dayText: itineraryText?.days,
    dates,
    destinationName: destinationName(tripRequest, destination),
  });

  const shell = planShell({
    request: tripRequest,
    destination: {
      name: destinationName(tripRequest, destination),
      region: destination?.region ?? "",
      country: destination?.country ?? "India",
    },
    targets,
    text: itineraryText,
  });

  const googleBlock = hasRealPlaces
    ? {
        days: plannedDays.map((day) => placePayloadFor(day)),
      }
    : null;

  let content: TripPlanContent = normalizePlanContent({
    ...shell,
    days: assembledDays,
    sources: [],
    safety: { ...shell.safety, sources: [] },
    placeSources: countPlaceSources(collectPlanPlaces({ ...shell, days: assembledDays })),
    placesFallback: hasRealPlaces ? fallback : googleBlock ? fallback : "none",
  });

  if (googleBlock) {
    const checked = enforcePlaceStopRules(content, plannedDays, targets.ageRule, {
      strictDay: !reused,
    });
    if (checked.problems.length && process.env.NODE_ENV !== "production") {
      console.warn(`[places] itinerary problems: ${checked.problems.join(" | ")}`);
    }
    content = {
      ...checked.content,
      days: checked.content.days.map((day) => {
        const planned = plannedDays.find((candidate) => candidate.day === day.day);
        if (!planned) return day;
        const stops = allowedStopsForDay(planned);
        return fillDayFromPlan(applyKnownPlaceMetadata(day, stops), planned);
      }),
    };
  }

  const routed = routingOutcome?.matrix && routingOutcome.routing
    ? finalizeRouting({
        content,
        routingOutcome,
        plannedDays,
        pace: targets.pace,
        config: routingConfig(),
      })
    : { content, travelTotal: 0 };

  content = routed.content;

  // A missing model answer still produces a complete plan: the template writer
  // fills every day from the routed stops (or the meal slots when there are no
  // places at all). This is the same degraded shape the old route returned.
  if (!itineraryText) {
    const degradedContent = buildDegradedPlan({
      request: tripRequest,
      destination: {
        name: destinationName(tripRequest, destination),
        region: destination?.region ?? "",
        country: destination?.country ?? "India",
      },
      targets,
      plannedDays,
      routedDays: new Map(routed.content.days.map((day) => [day.day, day.items])),
      startDate: tripRequest.startDate ?? null,
    });
    content = normalizePlanContent({ ...degradedContent, sources: [] });
  }

  const tierById = new Map(
    plannedDays.flatMap((day) =>
      day.places
        .filter((place) => place.tier)
        .map((place) => [place.placeId, place.tier] as const),
    ),
  );
  if (tierById.size) {
    content = {
      ...content,
      days: content.days.map((day) => ({
        ...day,
        items: day.items.map((item) =>
          item.placeId && tierById.has(item.placeId)
            ? { ...item, tier: tierById.get(item.placeId) }
            : item,
        ),
      })),
    };
  }

  const usedPlaces = collectPlanPlaces(content);

  // The itinerary is final and timeline-corrected. Emit it before enrichment if
  // enrichment is still not ready, so the user is never blocked on it.
  emit({ type: "itinerary", days: content.days });
  mark("itinerary");

  // ---- Wait for enrichment, but never past the timeout -------------------
  let resolvedEnrichment = enrichmentState.result;
  if (!enrichmentEmitted) {
    const waited = await Promise.race([
      enrichmentPromise,
      new Promise<null>((resolve) =>
        setTimeout(() => resolve(null), enrichmentWaitMs()),
      ),
    ]);
    resolvedEnrichment = waited ?? enrichmentState.result;
    if (!enrichmentEmitted) {
      const prepared = enrichmentResearchPromise
        ? await Promise.race([
            enrichmentResearchPromise,
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 2_000)),
          ])
        : null;
      // If the searches are still running, pass an empty research object rather
      // than starting a second set of Tavily calls.
      const safeResearch: EnrichmentResearch =
        prepared ?? {
          hotels: null,
          transport: null,
          food: null,
          merged: {
            queries: [],
            results: [],
            sources: [],
            searchedAt: new Date().toISOString(),
            cached: true,
          },
          tavilyCalls: 0,
        };
      const fallbackOnly = enrichmentInput
        ? await runCombinedEnrichment(enrichmentInput, {
            // An exhausted budget makes this deterministic: no Gemini call.
            budget: createBudget("plan-enrichment-timeout", 0),
            research: safeResearch,
            foodSearch: foodSearchPromise ?? undefined,
          })
        : null;
      if (fallbackOnly) {
        fallbackReasons.push("enrichment timeout: deterministic fallback used");
        applyEnrichment(fallbackOnly);
        stage("enriching", "degraded", "timeout");
      }
    }
  }

  const enrichment = resolvedEnrichment;
  const hotels = enrichment?.data.hotels.items ?? [];
  const transportOptions = enrichment?.data.transport.items ?? [];
  const selection = selectBudgetOptions({
    hotels,
    transport: transportOptions,
    request: tripRequest,
    targets,
  });

  // ---- Final budget: activities and misc now have a finished itinerary ---
  budgetState = budgetFromEnrichment(enrichment, tripRequest, targets, []);
  emit({ type: "budget", budget: budgetState });
  mark("budget");

  const finalBudget = computationToBudget(
    budgetState,
    tripRequest.budgetStyle ?? "Balanced",
    Math.max(1, tripRequest.people ?? 1),
  );

  // Make the plan and the budget agree: the recommended hotel/transport option
  // is the one the budget used.
  if (enrichment) {
    const budgetTier = tierFor(tripRequest.budgetStyle);
    const stay = selectedHotelAccommodation(
      hotels,
      selection,
      destination?.region ?? "",
      budgetTier,
    );
    if (stay) {
      content = {
        ...content,
        accommodation: [stay, ...content.accommodation].slice(0, 3),
      };
    }
    const outbound = selectedTransportLeg(
      transportOptions,
      selection.outboundIndex,
      budgetTier,
    );
    const returning = selectedTransportLeg(
      transportOptions,
      selection.returnIndex,
      budgetTier,
    );
    if (outbound) {
      content = {
        ...content,
        transport: {
          ...content.transport,
          toDestination: outbound,
          fromDestination: returning ?? content.transport.fromDestination,
        },
      };
    }
    content = {
      ...content,
      food: {
        ...content.food,
        perDay: enrichmentFoodDays(
          enrichment.data.food.items,
          content.food.perDay,
          targets.days,
          budgetTier,
        ),
      },
    };
  }

  // General research is only for the source list. It must never delay the final
  // payload behind a slow search; the enrichment research already has its own
  // 8s timeout.
  const generalResearch = await settleWithin(researchPromise, 2_000);
  const planSources = dedupeSources([
    ...(generalResearch?.sources ?? []),
    ...(enrichment?.sources ?? []),
  ]);

  content = {
    ...content,
    budget: finalBudget,
    sources: planSources,
    safety: { ...content.safety, sources: planSources },
  };

  const savedEnrichment = enrichment
    ? {
        hotels: enrichment.data.hotels.items,
        transport: enrichment.data.transport.items,
        food: {
          mustTry: enrichment.data.food.mustTry,
          days: enrichment.data.food.items,
        },
        checkedAt: enrichment.fallback ? todayISO() : enrichmentCheckedAt(enrichment),
        fallback: enrichment.fallback,
        selection,
        sections: {
          stay: {
            status: enrichment.data.hotels.status,
            source: sectionSource({
              status: enrichment.data.hotels.status,
              cacheHit: enrichment.telemetry.cacheHit,
              fallback: enrichment.fallback,
            }),
          },
          transport: {
            status: enrichment.data.transport.status,
            source: sectionSource({
              status: enrichment.data.transport.status,
              cacheHit: enrichment.telemetry.cacheHit,
              fallback: enrichment.fallback,
            }),
          },
          food: {
            status: enrichment.data.food.status,
            source: sectionSource({
              status: enrichment.data.food.status,
              cacheHit: enrichment.telemetry.cacheHit,
              fallback: enrichment.fallback,
            }),
          },
        },
      }
    : undefined;

  const basePlan = {
    ...content,
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    placePool: publicBackups(backups),
    placeSources: countPlaceSources(usedPlaces),
    placesRequestsUsed: requestsUsed,
    placesFoodRequests: enrichment?.telemetry.placesFoodCalls ?? 0,
    placesFallback: fallback,
    routing: routingOutcome?.routing ?? undefined,
    degraded: !itineraryText,
    assumptions: [
      ...content.assumptions,
      ...(shapeNotes ? [shapeNotes] : []),
      ...(fallback !== "none"
        ? [fallbackNote(fallback) ?? "Some places were suggested by AI."]
        : []),
      ...(enrichment?.fallback
        ? ["Some live details are estimates; confirm prices before booking."]
        : []),
    ],
    ...(savedEnrichment ? { enrichment: savedEnrichment } : {}),
  };

  const plan: TripPlan = tripPlanSchema.parse(basePlan);

  const tavilyCalls =
    (generalResearch && generalResearch.cached === false
      ? generalResearch.queries.length
      : 0) + (enrichment?.telemetry.tavilyCalls ?? 0);

  const meta: PlanMeta = {
    degraded: !itineraryText,
    llmReason: llmReason ?? textMeta.reason ?? (!itineraryText ? "text_unavailable" : null),
    model: textMeta.modelUsed,
    cached: textMeta.fromCache || Boolean(enrichment?.telemetry.cacheHit),
    calls: {
      gemini: itineraryBudget.used + enrichmentBudget.used,
      tavily: tavilyCalls,
      places: requestsUsed,
      placesFood: enrichment?.telemetry.placesFoodCalls ?? 0,
    },
    currency: enrichment
      ? {
          code: countryResolution.currency ?? "INR",
          source: enrichment.telemetry.currencySource,
          asOf: enrichment.telemetry.currencyAsOf,
        }
      : {
          code: countryResolution.currency ?? "INR",
          source: null,
          asOf: null,
        },
    cache: {
      itinerary: textMeta.fromCache,
      enrichment: Boolean(enrichment?.telemetry.cacheHit),
    },
    sections: {
      stay: {
        status: enrichment?.data.hotels.status ?? "failed",
        source: enrichment
          ? sectionSource({
              status: enrichment.data.hotels.status,
              cacheHit: enrichment.telemetry.cacheHit,
              fallback: enrichment.fallback,
            })
          : "fallback",
      },
      transport: {
        status: enrichment?.data.transport.status ?? "failed",
        source: enrichment
          ? sectionSource({
              status: enrichment.data.transport.status,
              cacheHit: enrichment.telemetry.cacheHit,
              fallback: enrichment.fallback,
            })
          : "fallback",
      },
      food: {
        status: enrichment?.data.food.status ?? "failed",
        source: enrichment
          ? sectionSource({
              status: enrichment.data.food.status,
              cacheHit: enrichment.telemetry.cacheHit,
              fallback: enrichment.fallback,
            })
          : "fallback",
      },
    },
    timings,
    timeToFirstSectionMs: firstSectionAt,
    fallbackReasons,
  };

  // One structured line per plan, with the call counts and section sources.
  console.info(
    `[plan] totalMs=${Date.now() - startedAt} gemini=${meta.calls.gemini} tavily=${meta.calls.tavily} places=${meta.calls.places} placesFood=${meta.calls.placesFood ?? 0} currency=${meta.currency?.code ?? "n/a"}/${meta.currency?.source ?? "n/a"} cache=${meta.cache.itinerary ? "itinerary" : ""}${meta.cache.enrichment ? "+enrichment" : ""} degraded=${meta.degraded ? "yes" : "no"} sections=${meta.sections.stay.status}/${meta.sections.transport.status}/${meta.sections.food.status} timeToFirstSectionMs=${meta.timeToFirstSectionMs ?? "n/a"} stages=${Object.entries(timings)
      .map(([key, value]) => `${key}:${value}`)
      .join(",")} fallbacks=${fallbackReasons.slice(0, 2).join(" | ") || "none"}`,
  );

  emit({ type: "done", plan, meta });
  return { plan, meta };
}

function settleWithin<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch(() => {
        clearTimeout(timer);
        resolve(null);
      });
  });
}

function dedupeSources(sources: { title: string; url: string }[]): { title: string; url: string }[] {
  const seen = new Set<string>();
  return sources.filter((source) => {
    if (!source.url || seen.has(source.url)) return false;
    seen.add(source.url);
    return true;
  });
}

