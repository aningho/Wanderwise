import { NextResponse } from "next/server";

import { apiErrorResponse, applyRateLimit, NO_STORE, readJsonBody, validationError } from "@/lib/api";
import { generateStructured, isMockMode } from "@/lib/ai/gemini";
import { mergeSources } from "@/lib/ai/sources";
import { WHATIF_PROMPT } from "@/lib/ai/prompts/whatif";
import { researchForWhatIf } from "@/lib/ai/research";
import { generateMockWhatIf } from "@/lib/mock/plan";
import { normalizePlanContent, stripPlanMeta } from "@/lib/planNormalize";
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
        plan: { ...content, id: plan.id, createdAt: new Date().toISOString() },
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

    return NextResponse.json(
      {
        plan: { ...content, id: plan.id, createdAt: new Date().toISOString() },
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
