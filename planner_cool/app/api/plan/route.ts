import { randomUUID } from "node:crypto";

import { NextResponse } from "next/server";

import { apiErrorResponse, applyRateLimit, NO_STORE, readJsonBody, validationError } from "@/lib/api";
import { generateStructured, isMockMode } from "@/lib/ai/gemini";
import { ITINERARY_PROMPT } from "@/lib/ai/prompts/itinerary";
import { researchForPlan } from "@/lib/ai/research";
import { describeTargets, getTripTargets } from "@/lib/ai/trip-targets";
import { gapInstructions, repairTripContent, validateTripCounts } from "@/lib/ai/trip-validation";
import { generateMockPlan } from "@/lib/mock/plan";
import { normalizePlanContent } from "@/lib/planNormalize";
import { fallbackNote, fillWithAi, missingCount } from "@/lib/places/ai-fallback";
import { buildPlannedDays, collectPlaces, countPlaceSources, fetchTouristFirstPage } from "@/lib/places/build-plan";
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
import { generateTripShape } from "@/lib/places/shape";
import type { PlannedDay, PlacePoolItem, TripShape } from "@/lib/places/types";
import { applyDayRouting, type DayRoutingOutcome } from "@/lib/routing/day-routing";
import { applyRoutingToDays } from "@/lib/routing/integrate";
import { openingWindowFor, routingConfig } from "@/lib/routing/config";
import type { LatLng } from "@/lib/routing/types";
import { tripPlanContentSchema, tripPlanSchema, type TripPlan, type TripPlanContent } from "@/lib/schemas/plan";
import { planRequestSchema } from "@/lib/schemas/tripRequest";

export const runtime = "nodejs";
export const maxDuration = 120;

const REPAIR_PROMPT = `You are WanderWise, fixing a finished day-by-day plan.
You receive the current JSON plan, the trip targets and a list of exact gaps.
Add or replace only what is needed to close the gaps. Keep every existing real place.
Never invent a tourist place, restaurant or hotel name: when real places are not in the
research, use a "local dish stop" (dish plus a real area or market, no invented business name).
Return the whole corrected plan JSON in the same schema. No markdown, no commentary.`;

const PLACE_BACKED_RULES = `
PLACE-BACKED MODE. The input's googlePlaces block lists the tourist places the application already
chose from Google Places. Use ONLY those names for tourist stops, each exactly once, on the day it
is listed. Do not add any other tourist place and do not rename one. The order of each day's
touristPlaces array is already optimised for driving time: keep that order exactly. Any
travelMinutes entry is a real driving estimate between two consecutive stops, in minutes: use
those minutes as given and never invent, change or remove a travel time. Do not write coordinates,
distances or route descriptions. An extra with generic=true has no real business name: keep its
wording and mark it a generic suggestion. Any nightlife item must include: Entry needs ID. Legal
drinking age differs by state.`;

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

export async function POST(request: Request) {
  const limited = applyRateLimit(request);
  if (limited) return limited;

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = planRequestSchema.safeParse(parsedBody.body);
  if (!parsed.success) return validationError(parsed.error);

  const tripRequest = {
    ...parsed.data.request,
    budgetStyle: parsed.data.budgetStyle ?? parsed.data.request.budgetStyle,
  };
  const destination = parsed.data.destination;

  const targets = getTripTargets(tripRequest);
  const targetText = describeTargets(targets);

  if (isMockMode()) {
    const plan = tripPlanSchema.parse(
      generateMockPlan(tripRequest, destination?.name ?? tripRequest.to),
    );
    return NextResponse.json(
      { plan, generatedAt: new Date().toISOString(), mock: true },
      { headers: NO_STORE },
    );
  }

  try {
    const research = await researchForPlan(tripRequest, destination);

    let plannedDays: PlannedDay[] = [];
    let backups: PlacePoolItem[] = [];
    let requestsUsed = 0;
    let fallback: "none" | "partial" | "full" = "none";
    let shapeNotes: string | null = null;
    let shapeDays: TripShape["days"] = [];

    const reusePool = parsed.data.reusePlan?.placePool ?? [];
    const reusable = destination && reusePool.length >= targets.days;

    if (destination && reusable) {
      const reuseShape: TripShape = {
        days: Array.from({ length: targets.days }, (_, index) => {
          const day = index + 1;
          const availability =
            targets.days > 1 && day === 1
              ? "arrival"
              : targets.days > 1 && day === targets.days
                ? "departure"
                : "full";
          return {
            day,
            availability,
            touristPlaces: 0,
            extras: [],
          };
        }),
        notes: "Reused the places already saved with this plan.",
      };
      const pool: PlacePoolItem[] = reusePool.map((place) => ({
        ...place,
        types: [],
        primaryType: null,
      }));
      const capacity = capacityForDay({ availability: "full" }, targets.pace);
      const edgeCapacity = ARRIVAL_DEPARTURE_CAPACITY;
      const perDay = Math.max(1, targets.days > 0 ? Math.floor(pool.length / targets.days) : 1);
      const fullQuota = Math.max(1, Math.min(capacity, perDay));
      const edgeQuota = Math.max(1, Math.min(edgeCapacity, Math.min(2, perDay)));
      for (const day of reuseShape.days) {
        day.touristPlaces = day.availability === "full" ? fullQuota : edgeQuota;
      }
      const planned = buildPlannedDays(reuseShape, pool, new Map());
      plannedDays = planned.days;
      shapeDays = reuseShape.days;
      backups = planned.backups;
      fallback = "none";
    } else if (destination) {
      const collectBase = {
        request: tripRequest,
        destination,
        nightlifeAllowed: targets.lateNight.allowed && nightlifeRequested(tripRequest),
        ageRule: targets.ageRule,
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
        const fill = await fillWithAi(built, tripRequest, destination);
        if (fill.places.length > 0) {
          const fillPlan = buildPlannedDays(shapeResult.shape, fill.places, new Map());
          plannedDays = mergePlannedDays(built.days, fillPlan.days);
          fallback = "partial";
        }
      }
    }

    const hasRealPlaces = plannedDays.some((day) => day.places.length > 0);
    const googleAttempted = requestsUsed > 0;

    const routingStartedAt = Date.now();
    const routingOutcome = hasRealPlaces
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

    const googleBlock = hasRealPlaces
      ? {
          requirement:
            "Use only these places for tourist stops on the matching day. Keep the given order of each day's touristPlaces exactly. Do not add or rename any tourist place.",
          days: plannedDays.map((day) => ({
            ...placePayloadFor(day),
            travelMinutes: routingOutcome?.coordById
              ? travelMinutesForDay(day, routingOutcome.coordById, routingOutcome.matrix)
              : [],
          })),
          backups: publicBackups(backups).slice(0, 8),
        }
      : null;

    const noInventedPlacesRule =
      googleAttempted && !googleBlock
        ? `
NO REAL PLACES ARE AVAILABLE: Google Places returned nothing usable for this trip. Do not invent
any tourist attraction, museum, fort, palace, viewpoint or business name. Use only a clearly
generic phrase such as "a local market in the old town" or "a nearby viewpoint", and mark it as a
generic suggestion. Prefer meals, rest and neighbourhood walks over named sights.`
        : "";

    const systemPrompt = googleBlock
      ? `${ITINERARY_PROMPT}\n${PLACE_BACKED_RULES}`
      : `${ITINERARY_PROMPT}${noInventedPlacesRule}`;

    const payload = {
      request: tripRequest,
      chosenDestination: destination ?? null,
      tripTargets: targetText,
      targets: {
        days: targets.days,
        pace: targets.pace,
        ageRule: targets.ageRule,
        foodPerFullDay: targets.food.perFullDay,
        foodMinimumPerDay: targets.food.minimumPerDay,
        sightsPerDay: targets.sights.perDay,
        sightsArrivalDeparture: targets.sights.arrivalDeparture,
        sunriseAllowed: targets.sunrise.allowed,
        sunriseMax: targets.sunrise.maxCount,
        lateNightAllowed: targets.lateNight.allowed,
        lateNightMax: targets.lateNight.maxCount,
      },
      ...(googleBlock ? { googlePlaces: googleBlock } : {}),
    };

    const ai = await generateStructured({
      schema: tripPlanContentSchema,
      systemPrompt,
      payload,
      research,
    });

    const normalized = normalizePlanContent({
      ...ai.data,
      sources: ai.sources,
      safety: { ...ai.data.safety, sources: ai.sources },
    });

    const checked = googleBlock
      ? enforcePlaceStopRules(normalized, plannedDays, targets.ageRule, {
          strictDay: !reusable,
        })
      : { content: normalized, problems: [] as string[] };
    if (checked.problems.length && process.env.NODE_ENV !== "production") {
      console.warn(`[places] itinerary problems: ${checked.problems.join(" | ")}`);
    }

    const filledBeforeRepair = {
      ...checked.content,
      days: checked.content.days.map((day) => {
        const planned = plannedDays.find((candidate) => candidate.day === day.day);
        if (!planned) return day;
        const stops = allowedStopsForDay(planned);
        return fillDayFromPlan(applyKnownPlaceMetadata(day, stops), planned);
      }),
    };

    const repaired = await repairTripContent({
      content: filledBeforeRepair,
      targets,
      repair: async (gaps, content) => {
        try {
          const fix = await generateStructured({
            schema: tripPlanContentSchema,
            systemPrompt: googleBlock
              ? `${REPAIR_PROMPT}\n${PLACE_BACKED_RULES}`
              : `${REPAIR_PROMPT}${noInventedPlacesRule}`,
            payload: {
              tripTargets: targetText,
              gaps,
              plan: content,
              ...(googleBlock ? { googlePlaces: googleBlock } : {}),
            },
            research,
          });
          return fix.data;
        } catch {
          return null;
        }
      },
    });

    const base = normalizePlanContent(repaired.content);
    const repairedChecked = googleBlock
      ? enforcePlaceStopRules(base, plannedDays, targets.ageRule, { strictDay: !reusable })
      : { content: base, problems: [] as string[] };
    if (repairedChecked.problems.length && process.env.NODE_ENV !== "production") {
      console.warn(`[places] repaired plan problems: ${repairedChecked.problems.join(" | ")}`);
    }

    const filledDays = repairedChecked.content.days.map((day) => {
      const planned = plannedDays.find((candidate) => candidate.day === day.day);
      if (!planned) return day;
      const stops = allowedStopsForDay(planned);
      const withMetadata = applyKnownPlaceMetadata(day, stops);
      return fillDayFromPlan(withMetadata, planned);
    });
    const finalContent = normalizePlanContent({
      ...repairedChecked.content,
      days: filledDays,
      map: { center: null, pins: [] },
      safety: { ...repairedChecked.content.safety, sources: base.sources },
    });

    const routed = routingOutcome?.matrix && routingOutcome.routing
      ? finalizeRouting({
          content: finalContent,
          routingOutcome,
          plannedDays,
          pace: targets.pace,
          config: routingConfig(),
        })
      : { content: finalContent, travelTotal: 0 };

    const usedPlaces = collectPlanPlaces(routed.content);

    if (process.env.NODE_ENV !== "production") {
      const report = validateTripCounts(routed.content, targets);
      console.info(
        `[WanderWise plan] food=${report.totalFood}/${report.foodTarget} sights=${report.totalSights} gaps=${gapInstructions(report).length} repaired=${repaired.repairedByModel}`,
      );
    }

    const plan: TripPlan = tripPlanSchema.parse({
      ...routed.content,
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      placePool: publicBackups(backups),
      placeSources: countPlaceSources(usedPlaces),
      placesRequestsUsed: requestsUsed,
      placesFallback: hasRealPlaces ? fallback : googleBlock ? fallback : "none",
      routing: routingOutcome?.routing ?? undefined,
      assumptions: [
        ...routed.content.assumptions,
        ...(shapeNotes ? [shapeNotes] : []),
        ...(googleBlock && fallback !== "none"
          ? [fallbackNote(fallback) ?? "Some places were suggested by AI."]
          : []),
      ],
    });

    console.info(
      `[places] requests=${requestsUsed} pool=${plan.placePool?.length ?? 0} used=${usedPlaces.length} fallback=${fallback === "none" ? "no" : "yes"}`,
    );

    return NextResponse.json(
      { plan, generatedAt: plan.createdAt, mock: false },
      { headers: NO_STORE },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}

function mergePlannedDays(primary: PlannedDay[], secondary: PlannedDay[]): PlannedDay[] {
  return primary.map((day) => {
    const extra = secondary.find((candidate) => candidate.day === day.day);
    if (!extra) return day;
    return { ...day, places: [...day.places, ...extra.places] };
  });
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
