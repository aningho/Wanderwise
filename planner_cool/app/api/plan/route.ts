import { randomUUID } from "node:crypto";

import { NextResponse } from "next/server";

import { apiErrorResponse, applyRateLimit, NO_STORE, readJsonBody, validationError } from "@/lib/api";
import { isMockMode } from "@/lib/ai/gemini";
import { ITINERARY_PROMPT, TEXT_REPAIR_PROMPT } from "@/lib/ai/prompts/itinerary";
import { researchForPlan } from "@/lib/ai/research";
import { describeTargets, getTripTargets } from "@/lib/ai/trip-targets";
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
import { tripPlanSchema, type TripPlan, type TripPlanContent } from "@/lib/schemas/plan";
import { planRequestSchema } from "@/lib/schemas/tripRequest";
import { callLLM, gatewayCapacity } from "@/lib/llm/gateway";
import { createBudget } from "@/lib/llm/budget";
import { llmConfig } from "@/lib/llm/config";
import { compactTripInput, estimateCompactTokens } from "@/lib/itinerary/compact-input";
import { assembleDays, planShell, textByPlaceId } from "@/lib/itinerary/assemble";
import { buildDegradedPlan } from "@/lib/itinerary/degraded-plan";
import {
  ITINERARY_MAX_OUTPUT_TOKENS,
  REPAIR_MAX_OUTPUT_TOKENS,
  itineraryTextSchema,
  textGaps,
  textIsUsable,
  type ItineraryText,
} from "@/lib/schemas/itinerary-text";

export const runtime = "nodejs";
export const maxDuration = 120;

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
  const config = llmConfig();
  const budget = createBudget("plan", config.maxCallsPerPlan);

  if (isMockMode()) {
    const plan = tripPlanSchema.parse(
      generateMockPlan(tripRequest, destination?.name ?? tripRequest.to),
    );
    return NextResponse.json(
      { plan, generatedAt: new Date().toISOString(), mock: true, meta: { degraded: false } },
      { headers: NO_STORE },
    );
  }

  try {
    // Part 4: decide once, before any work, whether the model can answer at all.
    // The non-LLM pipeline runs either way, so a degraded plan is still useful.
    const capacity = await gatewayCapacity(6_000);
    const degraded = capacity.degraded;
    const llmReason = degraded ? "no_model_capacity" : null;

    const research = degraded ? null : await researchForPlan(tripRequest, destination);

    let plannedDays: PlannedDay[] = [];
    let backups: PlacePoolItem[] = [];
    let requestsUsed = 0;
    let fallback: "none" | "partial" | "full" = "none";
    let shapeNotes: string | null = null;
    let shapeDays: TripShape["days"] = [];
    let reused = false;

    const reusePool = parsed.data.reusePlan?.placePool ?? [];
    const reusable = Boolean(destination && reusePool.length >= targets.days);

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
      const pool: PlacePoolItem[] = reusePool.map((place) => ({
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
      // The shape is deterministic now, so it costs no Gemini call and can run
      // alongside the first Places request.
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

    if (!degraded && plannedDays.some((day) => day.places.length > 0)) {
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
        budget,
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

        // Deterministic repair first: only ask the model again for real text
        // gaps, and only scoped to those days.
        const gaps = textGaps(result.data, expected);
        if (gaps.days.length && budget.used < budget.max) {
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
            budget,
            validate: textIsUsable,
          });
          if (!repair.degraded) itineraryText = mergeText(result.data, repair.data);
        }
      }
    }

    // ---- Assemble the plan: text from the model, everything else computed ---
    const text = itineraryText ? textByPlaceId(itineraryText.days) : new Map();
    const assembledDays = assembleDays({
      plannedDays,
      targets,
      text,
      dayText: itineraryText?.days,
      dates,
      destinationName: destination?.name ?? tripRequest.to ?? "this trip",
    });

    const shell = planShell({
      request: tripRequest,
      destination: {
        name: destination?.name ?? tripRequest.to ?? "Your destination",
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
      sources: research?.sources ?? [],
      safety: { ...shell.safety, sources: research?.sources ?? [] },
      placeSources: countPlaceSources(collectPlanPlaces({ ...shell, days: assembledDays })),
      placesFallback: hasRealPlaces ? fallback : googleBlock ? fallback : "none",
    });

    // Place rules still apply: the model's text cannot add a place, and the
    // deterministic fill covers any day that came back short.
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

    // The routing layer owns every time and travel value. This is the same
    // finalize step the previous pipeline used, so behaviour is unchanged.
    const routed = routingOutcome?.matrix && routingOutcome.routing
      ? finalizeRouting({
          content,
          routingOutcome,
          plannedDays,
          pace: targets.pace,
          config: routingConfig(),
        })
      : { content, travelTotal: 0 };

    const usedPlaces = collectPlanPlaces(routed.content);

    // ---- Degraded: return a complete plan built from templates ---------------
    if (!itineraryText) {
      const degradedContent = buildDegradedPlan({
        request: tripRequest,
        destination: {
          name: destination?.name ?? tripRequest.to ?? "Your destination",
          region: destination?.region ?? "",
          country: destination?.country ?? "India",
        },
        targets,
        plannedDays,
        routedDays: new Map(
          routed.content.days.map((day) => [day.day, day.items]),
        ),
        startDate: tripRequest.startDate ?? null,
      });

      const plan: TripPlan = tripPlanSchema.parse({
        ...normalizePlanContent({ ...degradedContent, sources: research?.sources ?? [] }),
        id: randomUUID(),
        createdAt: new Date().toISOString(),
        placePool: publicBackups(backups),
        placeSources: countPlaceSources(usedPlaces),
        placesRequestsUsed: requestsUsed,
        placesFallback: fallback === "full" ? "full" : hasRealPlaces ? fallback : "none",
        routing: routingOutcome?.routing ?? undefined,
        degraded: true,
        assumptions: [
          ...degradedContent.assumptions,
          ...(fallback !== "none"
            ? [fallbackNote(fallback) ?? "Google Places did not return enough places for this trip."]
            : []),
        ],
      });

      return NextResponse.json(
        {
          plan,
          generatedAt: plan.createdAt,
          mock: false,
          meta: {
            degraded: true,
            llmReason: llmReason ?? textMeta.reason ?? "text_unavailable",
          },
        },
        { headers: NO_STORE },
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
      degraded: false,
      assumptions: [
        ...routed.content.assumptions,
        ...(shapeNotes ? [shapeNotes] : []),
        ...(googleBlock && fallback !== "none"
          ? [fallbackNote(fallback) ?? "Some places were suggested by AI."]
          : []),
      ],
    });

    console.info(
      `[places] requests=${requestsUsed} pool=${plan.placePool?.length ?? 0} used=${usedPlaces.length} fallback=${fallback === "none" ? "no" : "yes"} llmCalls=${budget.used}`,
    );

    return NextResponse.json(
      {
        plan,
        generatedAt: plan.createdAt,
        mock: false,
        meta: {
          degraded: false,
          llmReason: null,
          model: textMeta.modelUsed,
          cached: textMeta.fromCache,
        },
      },
      { headers: NO_STORE },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}

/** Prefer the repaired day's text, keep the original wherever the repair is quiet. */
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
