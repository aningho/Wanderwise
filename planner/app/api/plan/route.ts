import { randomUUID } from "node:crypto";

import { NextResponse } from "next/server";

import { apiErrorResponse, applyRateLimit, NO_STORE, readJsonBody, validationError } from "@/lib/api";
import { generateStructured, isMockMode } from "@/lib/ai/gemini";
import { correctItineraryDays } from "@/lib/ai/correctItinerary";
import { generateMultiCityPlan } from "@/lib/ai/multiCity";
import { ITINERARY_PROMPT } from "@/lib/ai/prompts/itinerary";
import { validateItinerary } from "@/lib/itineraryValidation";
import { researchForPlan } from "@/lib/ai/research";
import { generateMockPlan } from "@/lib/mock/plan";
import { normalizePlanContent } from "@/lib/planNormalize";
import { fetchWeatherForPlace } from "@/lib/providers/openMeteo";
import { tripPlanContentSchema, tripPlanSchema, type TripPlan } from "@/lib/schemas/plan";
import { planRequestSchema } from "@/lib/schemas/tripRequest";

export const runtime = "nodejs";
export const maxDuration = 120;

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

  if (isMockMode()) {
    const plan = tripPlanSchema.parse(
      generateMockPlan(tripRequest, destination?.name ?? tripRequest.to),
    );
    return NextResponse.json(
      { plan, generatedAt: new Date().toISOString(), mock: true },
      { headers: NO_STORE },
    );
  }

  // Multi-city uses two rounds: a tiny route skeleton, then per-city day calls
  // in parallel (plus one non-itinerary call). If a provider/model fails, fall
  // through to the legacy single structured call so an existing trip still works.
  if (
    tripRequest.travelType === "Multi-City" &&
    (tripRequest.stops?.length ?? 0) >= 2
  ) {
    try {
      const generated = await generateMultiCityPlan(tripRequest, destination);
      const warnings = validateItinerary(generated, { pace: tripRequest.pace });
      const content = await correctItineraryDays(
        generated,
        tripRequest,
        null,
        warnings,
      );
      const plan: TripPlan = tripPlanSchema.parse({
        ...content,
        id: randomUUID(),
        createdAt: new Date().toISOString(),
      });
      return NextResponse.json(
        { plan, generatedAt: plan.createdAt, mock: false },
        { headers: NO_STORE },
      );
    } catch (error) {
      console.warn(
        "[WanderWise multi-city] falling back to one structured call",
        error instanceof Error ? error.message : error,
      );
    }
  }

  try {
    const research = await researchForPlan(tripRequest, destination);
    const weather = destination
      ? await fetchWeatherForPlace({
          name: destination.name,
          startDate: tripRequest.startDate,
          endDate: tripRequest.endDate,
          latitude: null,
          longitude: null,
        })
      : null;
    const ai = await generateStructured({
      schema: tripPlanContentSchema,
      systemPrompt: ITINERARY_PROMPT,
      payload: {
        request: tripRequest,
        chosenDestination: destination ?? null,
        weather: weather
          ? {
              days: weather.days,
              note: weather.note,
              typical: weather.typical,
            }
          : null,
      },
      research,
      maxOutputTokens: 9000,
    });

    const normalized = normalizePlanContent({
      ...ai.data,
      sources: ai.sources,
      safety: {
        ...ai.data.safety,
        // Keep only links that came from the live research step.
        sources: ai.sources,
      },
    });
    const warnings = validateItinerary(normalized, { pace: tripRequest.pace });
    const content = await correctItineraryDays(
      normalized,
      tripRequest,
      research,
      warnings,
    );

    const plan: TripPlan = tripPlanSchema.parse({
      ...content,
      id: randomUUID(),
      createdAt: new Date().toISOString(),
    });

    return NextResponse.json(
      { plan, generatedAt: plan.createdAt, mock: false },
      { headers: NO_STORE },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
