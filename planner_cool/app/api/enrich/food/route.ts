import { NextResponse } from "next/server";

import {
  apiErrorResponse,
  applyRateLimit,
  NO_STORE,
  readJsonBody,
  validationError,
} from "@/lib/api";
import { researchForFood } from "@/lib/ai/enrichment";
import {
  allowedSourceUrls,
  verifiedSourceName,
  verifiedUrl,
} from "@/lib/ai/enrichmentUtils";
import { generateStructured, isMockMode } from "@/lib/ai/gemini";
import { FOOD_PROMPT } from "@/lib/ai/prompts/enrichment";
import { todayISO } from "@/lib/dates";
import {
  enrichmentRequestSchema,
  foodContentSchema,
  type FoodResult,
} from "@/lib/schemas/enrichment";

export const runtime = "nodejs";
export const maxDuration = 60;

function mapsSearch(name: string, area: string | null, destination: string): string {
  const query = [name, area, destination].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

function unavailable(note: string): NextResponse<FoodResult> {
  return NextResponse.json(
    { mustTry: [], days: [], sources: [], checkedAt: todayISO(), note },
    { headers: NO_STORE },
  );
}

export async function POST(request: Request) {
  const limited = applyRateLimit(request);
  if (limited) return limited;

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = enrichmentRequestSchema.safeParse(parsedBody.body);
  if (!parsed.success) return validationError(parsed.error);

  if (isMockMode()) {
    return unavailable("Live details are unavailable right now.");
  }

  try {
    const research = await researchForFood(parsed.data);
    if (!research.results.length) {
      return unavailable("We couldn't find live food recommendations for this trip.");
    }

    const ai = await generateStructured({
      schema: foodContentSchema,
      systemPrompt: FOOD_PROMPT,
      payload: parsed.data,
      research,
      maxOutputTokens: 6000,
    });

    const allowed = allowedSourceUrls(ai.sources);
    const cleanPlace = (place: (typeof ai.data.days)[number]["breakfast"]) => {
      if (!place) return null;
      const sourceUrl = verifiedUrl(place.sourceUrl, allowed);
      return {
        ...place,
        famousFor: place.famousFor.slice(0, 4),
        sourceUrl,
        sourceName: verifiedSourceName(place.sourceUrl, allowed) ?? place.sourceName,
        mapsLink:
          verifiedUrl(place.mapsLink, allowed) ??
          mapsSearch(place.name, place.area, parsed.data.destination),
        checkedAt: todayISO(),
      };
    };

    const result: FoodResult = {
      mustTry: ai.data.mustTry.slice(0, 5),
      days: ai.data.days.map((day) => ({
        day: day.day,
        breakfast: cleanPlace(day.breakfast),
        lunch: cleanPlace(day.lunch),
        dinner: cleanPlace(day.dinner),
        snacks: cleanPlace(day.snacks),
      })),
      sources: ai.sources,
      checkedAt: todayISO(),
      note: ai.data.days.length
        ? "Prices seen on this date. Please confirm with the restaurant before paying."
        : "We couldn't find live restaurant details for this trip.",
    };

    return NextResponse.json(result, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof Error) {
      return unavailable("Live details unavailable right now.");
    }
    return apiErrorResponse(error);
  }
}
