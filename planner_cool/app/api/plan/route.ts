import { randomUUID } from "node:crypto";

import { NextResponse } from "next/server";

import { apiErrorResponse, applyRateLimit, NO_STORE, readJsonBody, validationError } from "@/lib/api";
import { generateStructured, isMockMode } from "@/lib/ai/gemini";
import { ITINERARY_PROMPT } from "@/lib/ai/prompts/itinerary";
import { researchForPlan } from "@/lib/ai/research";
import { generateMockPlan } from "@/lib/mock/plan";
import { normalizePlanContent } from "@/lib/planNormalize";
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

  try {
    const research = await researchForPlan(tripRequest, destination);
    const ai = await generateStructured({
      schema: tripPlanContentSchema,
      systemPrompt: ITINERARY_PROMPT,
      payload: {
        request: tripRequest,
        chosenDestination: destination ?? null,
      },
      research,
      maxOutputTokens: 9000,
    });

    const content = normalizePlanContent({
      ...ai.data,
      sources: ai.sources,
      safety: {
        ...ai.data.safety,
        // Keep only links that came from the live research step.
        sources: ai.sources,
      },
    });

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
