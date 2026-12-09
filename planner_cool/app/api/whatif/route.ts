import { NextResponse } from "next/server";

import { apiErrorResponse, applyRateLimit, NO_STORE, readJsonBody, validationError } from "@/lib/api";
import { isMockMode } from "@/lib/ai/gemini";
import { mergeSources } from "@/lib/ai/sources";
import { WHATIF_PROMPT } from "@/lib/ai/prompts/whatif";
import { researchForWhatIf } from "@/lib/ai/research";
import { generateMockWhatIf } from "@/lib/mock/plan";
import { applyDeterministicWhatIf } from "@/lib/itinerary/whatif-local";
import { callLLM } from "@/lib/llm/gateway";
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
    // Part 2h: only text really changes for some asks. A budget or pace change
    // is arithmetic on the existing plan, so answer it without a model call.
    const local = applyDeterministicWhatIf(plan, change);
    if (local) {
      const content = normalizePlanContent({ ...local.plan, sources: plan.sources });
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
          changed: local.changed,
          notes: local.notes,
          generatedAt: new Date().toISOString(),
          mock: false,
        },
        { headers: NO_STORE },
      );
    }

    const research = await researchForWhatIf(plan, change);
    const ai = await callLLM({
      task: "whatif",
      schema: whatIfContentSchema,
      systemPrompt: WHATIF_PROMPT,
      payload: {
        plan: stripPlanMeta(plan),
        change,
      },
      maxOutputTokens: 12_288,
    });

    if (ai.degraded) {
      // A what-if rewrites the whole plan. Without the model we cannot promise
      // the change was applied, so say so instead of returning the old plan.
      return NextResponse.json(
        {
          error:
            "The plan editor is unavailable right now. Your plan is unchanged; please try again shortly.",
        },
        { status: 503, headers: NO_STORE },
      );
    }

    const sources = mergeSources(plan.sources, research?.sources ?? []);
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
