import { z } from "zod";

import { requireStructured } from "@/lib/ai/gemini";
import { researchForPlan } from "@/lib/ai/research";
import type { CallBudget } from "@/lib/llm/budget";
import type { BuiltPlaceDays } from "@/lib/places/build-plan";
import type { PlacePoolItem } from "@/lib/places/types";
import type { ResearchResult } from "@/lib/search/tavily";
import type { DestinationChoice, TripRequest } from "@/lib/schemas/tripRequest";

const fallbackPlacesSchema = z.object({
  places: z.array(
    z.object({
      name: z.string(),
      reason: z.string(),
    }),
  ),
});

const FALLBACK_PROMPT = `You are WanderWise, helping when the Google Places provider is unavailable.
The traveller needs tourist places for their trip. Using only the research notes and general
well-known knowledge you are confident about, list real, established tourist places.
Rules:
- Only real, verified names that appear in the research notes or are widely established landmarks.
- Never invent a business name or a specific restaurant, hotel or tour operator.
- A generic suggestion is allowed only when it is clearly generic ("a local market in the old town").
- Return JSON: {"places":[{"name":"...","reason":"short text"}]}.`;

export type FallbackFill = {
  places: PlacePoolItem[];
  used: boolean;
};

function destinationPhrase(request: TripRequest, destination: DestinationChoice): string {
  return [destination.name, destination.region, destination.country]
    .filter((value): value is string => Boolean(value && value.trim()))
    .join(", ");
}

export function missingCount(built: BuiltPlaceDays): number {
  return built.days.reduce((sum, day) => {
    const planned = day.places.length;
    return sum + (planned === 0 ? 1 : 0);
  }, 0);
}

export function renameAsAi(place: PlacePoolItem, index: number): PlacePoolItem {
  return {
    ...place,
    source: "ai",
    rank: place.rank ?? index + 1,
  };
}

export async function fillWithAi(
  built: BuiltPlaceDays,
  request: TripRequest,
  destination: DestinationChoice,
  options: {
    /** Research already started by the plan pipeline, so Tavily runs once. */
    research?: ResearchResult | null;
    /** The plan's own call budget; this fill must not bypass it. */
    budget?: CallBudget;
  } = {},
): Promise<FallbackFill> {
  const needed = missingCount(built);
  if (needed <= 0) return { places: [], used: false };
  if (process.env.MOCK_AI === "true" || !process.env.GEMINI_API_KEY) {
    return { places: buildFromResearchlessFallback(built), used: true };
  }

  try {
    const research =
      options.research !== undefined
        ? options.research
        : await researchForPlan(request, destination);
    const result = await requireStructured({
      schema: fallbackPlacesSchema,
      systemPrompt: FALLBACK_PROMPT,
      payload: {
        destination: destinationPhrase(request, destination),
        missingPlaces: needed,
        interests: request.interests ?? [],
        pace: request.pace ?? "Balanced",
        ageGroups: request.health?.ageGroups ?? [],
      },
      research,
      task: "places-fallback",
      maxOutputTokens: 1_024,
      budget: options.budget,
    });

    const existing = new Set(
      built.days.flatMap((day) => day.places.map((place) => place.name.toLowerCase())),
    );
    const places = result.data.places
      .filter((place) => place.name.trim() && !existing.has(place.name.trim().toLowerCase()))
      .map((place, index) => ({
        placeId: `ai-${index + 1}-${place.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        name: place.name.trim(),
        rank: index + 1,
        reviewsCount: null,
        rating: null,
        address: "",
        source: "ai" as const,
        generic: false,
        types: [],
        primaryType: null,
      }))
      .slice(0, needed);

    return { places, used: places.length > 0 };
  } catch {
    return { places: buildFromResearchlessFallback(built), used: true };
  }
}

export function buildFromResearchlessFallback(built: BuiltPlaceDays): PlacePoolItem[] {
  const used = new Set(built.days.flatMap((day) => day.places.map((place) => place.placeId)));
  return built.pool
    .filter((place) => !used.has(place.placeId))
    .map((place, index) => renameAsAi(place, index));
}

export function fallbackNote(fallback: BuiltPlaceDays["stats"]["fallback"]): string | null {
  if (fallback === "full") {
    return "Google Places was unavailable for this trip, so these places were suggested by AI.";
  }
  if (fallback === "partial") {
    return "Some places were suggested by AI because Google Places did not return enough results.";
  }
  return null;
}
