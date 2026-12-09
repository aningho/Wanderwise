import { NextResponse } from "next/server";

import { apiErrorResponse, applyRateLimit, NO_STORE, readJsonBody, validationError } from "@/lib/api";
import { isMockMode } from "@/lib/ai/gemini";
import { ITINERARY_PROMPT } from "@/lib/ai/prompts/itinerary";
import { getTripTargets } from "@/lib/ai/trip-targets";
import { callLLM } from "@/lib/llm/gateway";
import { createBudget } from "@/lib/llm/budget";
import { llmConfig } from "@/lib/llm/config";
import { compactTripInput, estimateCompactTokens } from "@/lib/itinerary/compact-input";
import { textByPlaceId } from "@/lib/itinerary/assemble";
import type { PlannedDay } from "@/lib/places/types";
import { normalizePlanContent } from "@/lib/planNormalize";
import {
  ITINERARY_MAX_OUTPUT_TOKENS,
  itineraryTextSchema,
  textIsUsable,
  type ItineraryText,
} from "@/lib/schemas/itinerary-text";
import { tripPlanSchema, type TripPlan } from "@/lib/schemas/plan";
import { enhanceRequestSchema } from "@/lib/schemas/tripRequest";

export const runtime = "nodejs";
export const maxDuration = 90;

/**
 * "Enhance descriptions": replace template text on a degraded plan.
 *
 * This reuses the saved places, the saved routing matrix and the saved times, so
 * it makes 0 Google Places and 0 OSRM calls. Only the text call is made, and
 * only where a plan is actually thin, which is exactly one itinerary call.
 */
export async function POST(request: Request) {
  const limited = applyRateLimit(request);
  if (limited) return limited;

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = enhanceRequestSchema.safeParse(parsedBody.body);
  if (!parsed.success) return validationError(parsed.error);

  const { plan, request: tripRequest } = parsed.data;

  if (isMockMode()) {
    return NextResponse.json(
      { plan, enhanced: false, note: "Live text is unavailable right now.", mock: true },
      { headers: NO_STORE },
    );
  }

  const placeIds = daysFromPlan(plan);
  if (!placeIds.size) {
    return NextResponse.json(
      { plan, enhanced: false, note: "This plan has no named places to describe.", mock: false },
      { headers: NO_STORE },
    );
  }

  try {
    const targets = getTripTargets({ ...tripRequest, days: plan.facts.days });
    const config = llmConfig();
    const budget = createBudget("enhance", config.maxEnrichmentCalls);

    const compact = compactTripInput({
      plannedDays: daysAsPlanned(plan),
      targets,
      interests: tripRequest.interests ?? [],
      dates: new Map(
        plan.days.map((day) => [day.day, day.date]),
      ),
      notes: ["Rewrite the descriptions for this existing plan."],
    });

    const result = await callLLM({
      task: "itinerary",
      schema: itineraryTextSchema,
      systemPrompt: ITINERARY_PROMPT,
      payload: compact,
      cacheInput: {
        placeIds: daysFromPlan(plan),
        pace: targets.pace,
        interests: (tripRequest.interests ?? []).slice().sort(),
        enhance: true,
      },
      maxOutputTokens: ITINERARY_MAX_OUTPUT_TOKENS,
      tokenEstimate: estimateCompactTokens(compact),
      budget,
      validate: textIsUsable,
    });

    if (result.degraded) {
      return NextResponse.json(
        {
          plan,
          enhanced: false,
          note: "The writing model is busy right now. Try again later.",
          mock: false,
        },
        { headers: NO_STORE },
      );
    }

    const text = textByPlaceId(result.data.days);
    const enhanced: TripPlan = tripPlanSchema.parse(
      normalizePlanContent({
        ...applyDescriptionText(plan, text),
        sources: plan.sources,
      }),
    );

    return NextResponse.json(
      {
        plan: {
          ...enhanced,
          id: plan.id,
          createdAt: plan.createdAt,
          routing: plan.routing,
          degraded: false,
        },
        enhanced: true,
        note: "Descriptions updated.",
        mock: false,
      },
      { headers: NO_STORE },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}

/** The placeIds already saved on the plan, per day: the text input. */
function daysFromPlan(plan: TripPlan): Map<number, string[]> {
  const map = new Map<number, string[]>();
  for (const day of plan.days) {
    const ids = day.items
      .filter((item) => item.type === "attraction" && item.placeId)
      .map((item) => item.placeId as string);
    if (ids.length) map.set(day.day, ids);
  }
  return map;
}

/** Minimal PlannedDay-shaped input so the compactor can run without Places. */
function daysAsPlanned(plan: TripPlan): PlannedDay[] {
  return plan.days.map((day) => ({
    day: day.day,
    availability:
      day.day === 1 && plan.facts.days > 1
        ? "arrival"
        : day.day === plan.facts.days && plan.facts.days > 1
          ? "departure"
          : "full",
    places: day.items
      .filter((item) => item.type === "attraction" && item.placeId)
      .map((item) => ({
        placeId: item.placeId as string,
        name: item.place,
        rank: item.rank ?? null,
        reviewsCount: item.reviewsCount ?? null,
        rating: item.rating ?? null,
        address: "",
        source: item.source ?? "google_places",
        generic: item.generic ?? false,
        types: [],
        primaryType: null,
      })),
    extras: [],
  }));
}

/** Replace only description and tip; never a time, order or place. */
function applyDescriptionText(
  plan: TripPlan,
  text: Map<string, { description: string; tip: string }>,
) {
  if (!text.size) return plan;
  return {
    ...plan,
    days: plan.days.map((day) => ({
      ...day,
      items: day.items.map((item) => {
        if (item.type !== "attraction" || !item.placeId) return item;
        const written = text.get(item.placeId);
        if (!written) return item;
        return {
          ...item,
          description: written.description,
          tip: written.tip || item.tip,
        };
      }),
    })),
  };
}

export type { ItineraryText };
