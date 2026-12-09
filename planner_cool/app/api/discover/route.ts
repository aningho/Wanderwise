import { NextResponse } from "next/server";

import { apiErrorResponse, applyRateLimit, NO_STORE, readJsonBody, validationError } from "@/lib/api";
import { isMockMode } from "@/lib/ai/gemini";
import { DISCOVER_PROMPT } from "@/lib/ai/prompts/discover";
import { researchForDiscover } from "@/lib/ai/research";
import { generateMockDiscover } from "@/lib/mock/discover";
import { callLLM } from "@/lib/llm/gateway";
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
    const ai = await callLLM({
      task: "discover",
      schema: discoverContentSchema,
      systemPrompt: DISCOVER_PROMPT,
      payload: {
        request: tripRequest,
        exclude: exclude ?? [],
        seed: seed ?? null,
      },
      maxOutputTokens: 4_096,
    });

    if (ai.degraded) {
      // Discovery is a browsing aid, not a saved plan: say so instead of
      // returning three invented destinations.
      return NextResponse.json(
        {
          error:
            "Destination suggestions are unavailable right now. Please try again in a few minutes.",
        },
        { status: 503, headers: NO_STORE },
      );
    }

    const content = {
      ...ai.data,
      // Tavily is the authority for URLs, not the model.
      sources: research?.sources ?? [],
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
