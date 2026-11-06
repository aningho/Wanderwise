import { NextResponse } from "next/server";

import { apiErrorResponse, applyRateLimit, NO_STORE, readJsonBody, validationError } from "@/lib/api";
import { cacheKey, getCached, setCached } from "@/lib/ai/cache";
import { generateStructured, isMockMode } from "@/lib/ai/gemini";
import { IDEAS_PROMPT } from "@/lib/ai/prompts/multiCity";
import { searchTavily } from "@/lib/search/tavily";
import { ideasRequestSchema, tripIdeasResponseSchema } from "@/lib/schemas/multiCity";

export const runtime = "nodejs";
export const maxDuration = 60;

const IDEAS_TTL_MS = 30 * 60_000;

export async function POST(request: Request) {
  const limited = applyRateLimit(request);
  if (limited) return limited;

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = ideasRequestSchema.safeParse(parsedBody.body);
  if (!parsed.success) return validationError(parsed.error);

  const { request: tripRequest, plan } = parsed.data;
  const key = cacheKey({
    provider: "ideas",
    planId: plan.id,
    request: tripRequest,
    strict: tripRequest.strictBudget ?? false,
  });
  const cached = getCached<unknown>(key);
  if (cached) return NextResponse.json(cached, { headers: NO_STORE });

  if (isMockMode()) {
    return NextResponse.json(
      {
        ideas: [],
        assumptions: [
          "Ideas are unavailable in mock mode. Add Gemini and Tavily keys to generate them.",
        ],
        sources: [],
      },
      { headers: NO_STORE },
    );
  }

  try {
    const budget = tripRequest.budget
      ? `budget ${tripRequest.budget} INR ${tripRequest.budgetMode ?? "total"}`
      : "no fixed budget";
    const research = await searchTavily(
      [
        `two and three city trip ideas from ${tripRequest.from ?? "India"} for ${plan.facts.days} days ${budget}`,
        `nearby countries or regions for a ${plan.facts.days}-day trip from ${tripRequest.from ?? "India"} ${budget}`,
      ],
      { maxResults: 4, ttlMs: IDEAS_TTL_MS },
    );

    const ai = await generateStructured({
      schema: tripIdeasResponseSchema,
      systemPrompt: IDEAS_PROMPT,
      payload: {
        request: tripRequest,
        plan: {
          destination: plan.destination,
          facts: plan.facts,
          budget: plan.budget,
          stops: plan.stops ?? [],
          documents: plan.documents,
          food: plan.food,
        },
        strictBudget: Boolean(tripRequest.strictBudget),
      },
      research,
      maxOutputTokens: 2800,
    });

    const strictCap =
      tripRequest.strictBudget && tripRequest.budget ? tripRequest.budget : null;
    const ideas = strictCap
      ? ai.data.ideas.filter((idea) => idea.costLow <= strictCap)
      : ai.data.ideas;
    const result = {
      ...ai.data,
      ideas,
      // Tavily is the authority for URLs; no partner links are accepted here.
      sources: ai.sources,
    };
    setCached(key, result, IDEAS_TTL_MS);
    return NextResponse.json(result, { headers: NO_STORE });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
