import { randomUUID } from "node:crypto";

import { NextResponse } from "next/server";

import { apiErrorResponse, applyRateLimit, NO_STORE, readJsonBody, validationError } from "@/lib/api";
import { generateStructured, isMockMode } from "@/lib/ai/gemini";
import { ITINERARY_PROMPT } from "@/lib/ai/prompts/itinerary";
import { researchForPlan } from "@/lib/ai/research";
import { describeTargets, getTripTargets } from "@/lib/ai/trip-targets";
import { gapInstructions, repairTripContent, validateTripCounts } from "@/lib/ai/trip-validation";
import { generateMockPlan } from "@/lib/mock/plan";
import { normalizePlanContent } from "@/lib/planNormalize";
import { tripPlanContentSchema, tripPlanSchema, type TripPlan } from "@/lib/schemas/plan";
import { planRequestSchema } from "@/lib/schemas/tripRequest";

export const runtime = "nodejs";
export const maxDuration = 120;

const REPAIR_PROMPT = `You are WanderWise, fixing a finished day-by-day plan.
You receive the current JSON plan, the trip targets and a list of exact gaps.
Add or replace only what is needed to close the gaps. Keep every existing real place.
Never invent a restaurant or hotel name: when real places are not in the research, use a
"local dish stop" (dish plus a real area or market, no invented business name).
Return the whole corrected plan JSON in the same schema. No markdown, no commentary.`;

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

  // One set of counts for the prompt, the validation and the repair call.
  const targets = getTripTargets(tripRequest);
  const targetText = describeTargets(targets);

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
        tripTargets: targetText,
        targets: {
          days: targets.days,
          pace: targets.pace,
          ageRule: targets.ageRule,
          foodPerFullDay: targets.food.perFullDay,
          foodMinimumPerDay: targets.food.minimumPerDay,
          sightsPerDay: targets.sights.perDay,
          sightsArrivalDeparture: targets.sights.arrivalDeparture,
          sunriseAllowed: targets.sunrise.allowed,
          sunriseMax: targets.sunrise.maxCount,
          lateNightAllowed: targets.lateNight.allowed,
          lateNightMax: targets.lateNight.maxCount,
        },
      },
      research,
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

    // Check the counts, make at most ONE repair call, then fill any remaining
    // gap deterministically. The plan never leaves with an empty food slot or
    // an empty day.
    const repaired = await repairTripContent({
      content: normalized,
      targets,
      repair: async (gaps, content) => {
        try {
          const fix = await generateStructured({
            schema: tripPlanContentSchema,
            systemPrompt: REPAIR_PROMPT,
            payload: {
              tripTargets: targetText,
              gaps,
              plan: content,
            },
            research,
            // The repair returns the whole plan again, so it gets the same
            // (full) output budget as the first call.
          });
          return fix.data;
        } catch {
          return null;
        }
      },
    });

    const content = normalizePlanContent(repaired.content);

    if (process.env.NODE_ENV !== "production") {
      const report = validateTripCounts(content, targets);
      console.info(
        `[WanderWise plan] food=${report.totalFood}/${report.foodTarget} sights=${report.totalSights} gaps=${gapInstructions(report).length} repaired=${repaired.repairedByModel}`,
      );
    }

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
