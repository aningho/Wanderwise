import { NextResponse } from "next/server";

import {
  apiErrorResponse,
  applyRateLimit,
  NO_STORE,
  readJsonBody,
  validationError,
} from "@/lib/api";
import { runCombinedEnrichment } from "@/lib/ai/enrichment";
import { isMockMode } from "@/lib/ai/gemini";
import { todayISO } from "@/lib/dates";
import {
  enrichmentRequestSchema,
  type CombinedEnrichment,
} from "@/lib/schemas/enrichment";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Lazy combined enrichment: one request, one Gemini call, all three sections.
 *
 * This is what the "Load hotels, transport and food" action calls. The three
 * per-section routes stay for deep links and retries of a single card.
 */
export async function POST(request: Request) {
  const limited = applyRateLimit(request);
  if (limited) return limited;

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = enrichmentRequestSchema.safeParse(parsedBody.body);
  if (!parsed.success) return validationError(parsed.error);

  if (isMockMode()) {
    return NextResponse.json(
      {
        hotels: { options: [], sources: [], checkedAt: todayISO(), note: null },
        transport: { options: [], sources: [], checkedAt: todayISO(), note: null },
        food: { mustTry: [], days: [], sources: [], checkedAt: todayISO(), note: null },
        degraded: true,
        checkedAt: todayISO(),
      },
      { headers: NO_STORE },
    );
  }

  try {
    const combined = await runCombinedEnrichment(parsed.data);
    if (!combined.data) {
      return NextResponse.json(
        {
          hotels: { options: [], sources: [], checkedAt: todayISO(), note: null },
          transport: { options: [], sources: [], checkedAt: todayISO(), note: null },
          food: { mustTry: [], days: [], sources: [], checkedAt: todayISO(), note: null },
          degraded: true,
          checkedAt: todayISO(),
        },
        { headers: NO_STORE },
      );
    }

    const content: CombinedEnrichment = combined.data;
    return NextResponse.json(
      {
        ...content,
        sources: combined.sources,
        degraded: combined.degraded,
        checkedAt: todayISO(),
      },
      { headers: NO_STORE },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
