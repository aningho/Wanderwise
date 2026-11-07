import { NextResponse } from "next/server";

import { applyRateLimit, NO_STORE, readJsonBody, validationError } from "@/lib/api";
import { fetchTypicalWeather } from "@/lib/ai/typicalWeather";
import { emptyWeatherResult, fetchWeatherForPlace } from "@/lib/providers/openMeteo";
import { enrichmentRequestSchema } from "@/lib/schemas/enrichment";
import type { WeatherResult } from "@/lib/schemas/weather";

export const runtime = "nodejs";
export const maxDuration = 60;

const UNAVAILABLE_NOTE =
  "Weather is unavailable right now. Check the forecast closer to your trip.";

export async function POST(request: Request) {
  const limited = applyRateLimit(request);
  if (limited) return limited;

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = enrichmentRequestSchema.safeParse(body.body);
  if (!parsed.success) return validationError(parsed.error);

  const { request: tripRequest, plan } = parsed.data;
  const destination = plan.destination;

  const location = destination.name.trim() || tripRequest.to?.trim() || "Your destination";
  // The request is the source of truth for dates; the plan is a fallback when
  // the traveller left them blank.
  const startDate = tripRequest.startDate ?? plan.facts.startDate ?? null;
  const endDate = tripRequest.endDate ?? plan.facts.endDate ?? null;

  try {
    let weather: WeatherResult = await fetchWeatherForPlace({
      name: location,
      startDate,
      endDate,
      latitude: destination.lat,
      longitude: destination.lng,
    });
    if (!weather.days.length && weather.typical && startDate && endDate) {
      const typical = await fetchTypicalWeather({
        location,
        startDate,
        endDate,
        note: weather.note,
      });
      if (typical) weather = typical;
    }
    return NextResponse.json(weather, { headers: NO_STORE });
  } catch (error) {
    // fetchWeatherForPlace is already calm; this is the belt-and-braces path.
    console.error("[WanderWise weather]", error);
    return NextResponse.json(
      emptyWeatherResult(location, UNAVAILABLE_NOTE, {
        lat: destination.lat,
        lng: destination.lng,
      }),
      { headers: NO_STORE },
    );
  }
}
