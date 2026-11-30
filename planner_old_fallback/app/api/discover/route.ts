import { NextResponse } from "next/server";

import { apiErrorResponse, applyRateLimit, NO_STORE, readJsonBody, validationError } from "@/lib/api";
import { generateStructured, isMockMode } from "@/lib/ai/gemini";
import { DISCOVER_PROMPT } from "@/lib/ai/prompts/discover";
import { researchForDiscover } from "@/lib/ai/research";
import { generateMockDiscover } from "@/lib/mock/discover";
import { discoverContentSchema, type DiscoverResult } from "@/lib/schemas/plan";
import { discoverRequestSchema } from "@/lib/schemas/tripRequest";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(request: Request) {
  const limited = applyRateLimit(request);
  if (limited) return limited;

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = discoverRequestSchema.safeParse(parsedBody.body);
  if (!parsed.success) return validationError(parsed.error);

  const { request: tripRequest, exclude, seed } = parsed.data;

  if (isMockMode()) {
    const result = generateMockDiscover(tripRequest, { exclude, seed });
    return NextResponse.json(result, { headers: NO_STORE });
  }

  try {
    const research = await researchForDiscover(tripRequest);
    const ai = await generateStructured({
      schema: discoverContentSchema,
      systemPrompt: DISCOVER_PROMPT,
      payload: {
        request: tripRequest,
        exclude: exclude ?? [],
        seed: seed ?? null,
      },
      research,
      maxOutputTokens: 7000,
    });

    const content = {
      ...ai.data,
      // Tavily is the authority for URLs, not the model.
      sources: ai.sources,
    };

    const result: DiscoverResult = {
      ...content,
      generatedAt: new Date().toISOString(),
      mock: false,
    };

    return NextResponse.json(result, { headers: NO_STORE });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
