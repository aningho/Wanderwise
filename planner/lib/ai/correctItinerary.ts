import { z } from "zod";

import { generateStructured } from "@/lib/ai/gemini";
import { HONESTY_RULES } from "@/lib/ai/prompts/rules";
import { normalizePlanContent } from "@/lib/planNormalize";
import type { ItineraryWarning } from "@/lib/itineraryValidation";
import { dayPlanSchema, type TripPlanContent } from "@/lib/schemas/plan";
import type { ResearchResult } from "@/lib/search/tavily";
import type { TripRequest } from "@/lib/schemas/tripRequest";

const correctedDaysSchema = z.object({
  days: z.array(dayPlanSchema).min(1),
});

const CORRECTION_PROMPT = `You are correcting a WanderWise itinerary after a TypeScript validation pass.

${HONESTY_RULES}

Return ONLY the corrected days array. Keep the same day numbers, dates and cities. Fix every
listed violation where possible:
- no overlapping items and enough travel time between them;
- respect pace windows, breakfast 07:30-10:30, lunch 12:30-15:00 and dinner 19:30-22:00;
- never schedule a place when it is known closed, after closing, or on a closed day;
- respect last entry and keep unknown-hours places in daylight with "Timings unconfirmed";
- if rain is likely, move exposed outdoor sights to a drier block or swap in an indoor option;
- keep evening/night plans and the four-block structure.
Do not invent a new attraction, restaurant, opening time or price. If a fix is impossible with
the known data, preserve the place but add a clear tip. Return every existing day, in order.`;

export async function correctItineraryDays(
  content: TripPlanContent,
  request: TripRequest,
  research: ResearchResult | null,
  warnings: ItineraryWarning[],
): Promise<TripPlanContent> {
  const hardProblems = warnings.filter((warning) => warning.severity === "error");
  if (!hardProblems.length) return content;

  try {
    const ai = await generateStructured({
      schema: correctedDaysSchema,
      systemPrompt: CORRECTION_PROMPT,
      payload: {
        request,
        days: content.days,
        stops: content.stops ?? [],
        violations: hardProblems.slice(0, 12),
      },
      research,
      maxOutputTokens: 7000,
    });

    return normalizePlanContent({
      ...content,
      days: ai.data.days,
    });
  } catch (error) {
    console.warn(
      "[WanderWise itinerary correction]",
      error instanceof Error ? error.message : error,
    );
    return content;
  }
}
