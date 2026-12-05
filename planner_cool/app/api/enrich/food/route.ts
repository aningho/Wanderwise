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

    // Part 4: never let a day go out with an empty food slot. A missing slot
    // becomes a "local dish stop" that names a real local dish and area, not a
    // made-up business, and is priced as an estimate.
    const mustTryForFallback = ai.data.mustTry
      .map((dish) => dish.trim())
      .filter(Boolean);
    const dishFor = (index: number) =>
      mustTryForFallback[index % Math.max(1, mustTryForFallback.length)] ??
      "a local breakfast or thali";
    const localDishPlace = (index: number) => {
      const labels = ["breakfast", "lunch", "dinner", "snacks"] as const;
      const label = labels[index % labels.length];
      return {
        name: `Try ${dishFor(index)} around ${parsed.data.destination}`,
        type: "street food" as const,
        area: parsed.data.destination,
        cuisine: "local",
        vegFriendly: "unknown" as const,
        famousFor: [`Local dish stop for ${label}`, "Ask locals for a favourite stall"],
        // No price is invented for a dish stop; "NA" is the honest label.
        typicalPrice: null,
        priceUnit: null,
        priceStatus: "na" as const,
        rating: null,
        mapsLink: mapsSearch(
          `local food ${parsed.data.destination}`,
          null,
          parsed.data.destination,
        ),
        sourceName: null,
        sourceUrl: null,
        checkedAt: todayISO(),
      };
    };

    const result: FoodResult = {
      mustTry: ai.data.mustTry.slice(0, 5),
      days: ai.data.days.map((day) => {
        const breakfast = cleanPlace(day.breakfast) ?? localDishPlace(0);
        const lunch = cleanPlace(day.lunch) ?? localDishPlace(1);
        const dinner = cleanPlace(day.dinner) ?? localDishPlace(2);
        const snacks = cleanPlace(day.snacks) ?? localDishPlace(3);
        return { day: day.day, breakfast, lunch, dinner, snacks };
      }),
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
