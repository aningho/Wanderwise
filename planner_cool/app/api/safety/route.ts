import { NextResponse } from "next/server";

import { apiErrorResponse, applyRateLimit, NO_STORE, readJsonBody, validationError } from "@/lib/api";
import { isMockMode } from "@/lib/ai/gemini";
import { SAFETY_PROMPT } from "@/lib/ai/prompts/safety";
import { researchForSafety } from "@/lib/ai/research";
import { generateMockSafety } from "@/lib/mock/safety";
import { callLLM } from "@/lib/llm/gateway";
import { safetyReportSchema } from "@/lib/schemas/plan";
import { safetyRequestSchema } from "@/lib/schemas/tripRequest";

export const runtime = "nodejs";
export const maxDuration = 90;

export async function POST(request: Request) {
  const limited = applyRateLimit(request);
  if (limited) return limited;

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = safetyRequestSchema.safeParse(parsedBody.body);
  if (!parsed.success) return validationError(parsed.error);

  const { destination, startDate, endDate } = parsed.data;

  if (isMockMode()) {
    const report = generateMockSafety(destination, startDate, endDate);
    return NextResponse.json(
      { report, generatedAt: new Date().toISOString(), mock: true },
      { headers: NO_STORE },
    );
  }

  try {
    const research = await researchForSafety(destination, startDate);
    const ai = await callLLM({
      task: "safety",
      schema: safetyReportSchema,
      systemPrompt: SAFETY_PROMPT,
      payload: { destination, startDate: startDate ?? null, endDate: endDate ?? null },
      maxOutputTokens: 3_072,
    });

    if (ai.degraded) {
      return NextResponse.json(
        {
          error: "Safety details are unavailable right now. Please try again in a few minutes.",
        },
        { status: 503, headers: NO_STORE },
      );
    }

    const report = {
      ...ai.data,
      // Do not trust model-added links; Tavily's results are the source list.
      sources: research?.sources ?? [],
    };

    return NextResponse.json(
      { report, generatedAt: new Date().toISOString(), mock: false },
      { headers: NO_STORE },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
