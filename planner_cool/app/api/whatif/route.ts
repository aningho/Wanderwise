import { NextResponse } from "next/server";

import { apiErrorResponse, applyRateLimit, NO_STORE, readJsonBody, validationError } from "@/lib/api";
import { generateStructured, isMockMode } from "@/lib/ai/gemini";
import { mergeSources } from "@/lib/ai/sources";
import { WHATIF_PROMPT } from "@/lib/ai/prompts/whatif";
import { researchForWhatIf } from "@/lib/ai/research";
import { generateMockWhatIf } from "@/lib/mock/plan";
import { normalizePlanContent, stripPlanMeta } from "@/lib/planNormalize";
import type { TripPlan, TripPlanContent } from "@/lib/schemas/plan";
import { whatIfContentSchema, whatIfRequestSchema } from "@/lib/schemas/plan";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(request: Request) {
  const limited = applyRateLimit(request);
  if (limited) return limited;

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = whatIfRequestSchema.safeParse(parsedBody.body);
  if (!parsed.success) return validationError(parsed.error);

  const { plan, change } = parsed.data;

  if (isMockMode()) {
    const result = generateMockWhatIf(plan, change);
    const content = normalizePlanContent(result.plan);
    return NextResponse.json(
      {
        plan: {
          ...content,
          id: plan.id,
          createdAt: new Date().toISOString(),
          placePool: plan.placePool ?? [],
          placeSources: plan.placeSources,
          placesRequestsUsed: 0,
          placesFallback: plan.placesFallback ?? "none",
        },
        changed: result.changed,
        notes: result.notes,
        generatedAt: new Date().toISOString(),
        mock: true,
      },
      { headers: NO_STORE },
    );
  }

  try {
    const research = await researchForWhatIf(plan, change);
    const ai = await generateStructured({
      schema: whatIfContentSchema,
      systemPrompt: WHATIF_PROMPT,
      payload: {
        plan: stripPlanMeta(plan),
        change,
      },
      research,
      // A what-if rewrites the entire plan, so it uses the same full output
      // budget as a fresh generation. A small cap truncated long plans.
    });

    const sources = mergeSources(plan.sources, ai.sources);
    const content = normalizePlanContent({
      ...ai.data.plan,
      sources,
      safety: {
        ...ai.data.plan.safety,
        sources,
      },
    });

    const withPlaceData = carryPlaceData(content, plan);

    return NextResponse.json(
      {
        plan: {
          ...withPlaceData,
          id: plan.id,
          createdAt: new Date().toISOString(),
          placePool: plan.placePool ?? [],
          placeSources: plan.placeSources,
          placesRequestsUsed: 0,
          placesFallback: plan.placesFallback ?? "none",
        },
        changed: ai.data.changed,
        notes: ai.data.notes,
        generatedAt: new Date().toISOString(),
        mock: false,
      },
      { headers: NO_STORE },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}

function carryPlaceData(
  content: TripPlanContent,
  previous: TripPlan,
): TripPlanContent {
  const known = new Map<string, { placeId: string; reviewsCount: number | null; rating: number | null; source: "google_places" | "ai"; generic: boolean }>();
  for (const day of previous.days) {
    for (const item of day.items) {
      if (item.type === "attraction" && item.placeId) {
        known.set(item.place.toLowerCase(), {
          placeId: item.placeId,
          reviewsCount: item.reviewsCount ?? null,
          rating: item.rating ?? null,
          source: item.source ?? "google_places",
          generic: item.generic ?? false,
        });
      }
    }
  }

  return {
    ...content,
    days: content.days.map((day) => ({
      ...day,
      items: day.items.map((item) => {
        if (item.type !== "attraction") return item;
        const match = known.get(item.place.toLowerCase());
        if (!match) return item;
        return {
          ...item,
          placeId: match.placeId,
          reviewsCount: match.reviewsCount,
          rating: match.rating,
          source: match.source,
          generic: match.generic,
        };
      }),
    })),
  };
}
