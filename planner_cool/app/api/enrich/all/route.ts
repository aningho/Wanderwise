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
import { createBudget } from "@/lib/llm/budget";
import { llmConfig } from "@/lib/llm/config";
import { todayISO } from "@/lib/dates";
import { enrichmentRequestSchema } from "@/lib/schemas/enrichment";
import type { EnrichmentResult } from "@/lib/ai/enrichment";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Lazy combined enrichment: one request, at most one Gemini call, all three
 * sections.
 *
 * The response always carries a per-section `status`, so the UI can render a
 * ready section next to a failed one. A scheduled degradation is a 200, never a
 * 500: only invalid input is a 400.
 */
function sectionResponse(result: EnrichmentResult) {
  const checkedAt = todayISO();
  const { data } = result;

  return {
    hotels: {
      status: data.hotels.status,
      options: data.hotels.items,
      checkedAt: result.fallback ? null : checkedAt,
      note:
        data.hotels.status === "degraded"
          ? "Estimated from the trip's budget style; no live rate was available."
          : null,
      estimated: result.fallback,
    },
    transport: {
      status: data.transport.status,
      options: data.transport.items,
      checkedAt: result.fallback ? null : checkedAt,
      note:
        data.transport.status === "degraded"
          ? "Estimated fares for your travel mode; confirm with the operator."
          : null,
      estimated: result.fallback,
    },
    food: {
      status: data.food.status,
      mustTry: data.food.mustTry,
      days: data.food.items,
      checkedAt: result.fallback ? null : checkedAt,
      note:
        data.food.status === "degraded"
          ? "Local dish stops or reused place names; no new restaurant was confirmed."
          : null,
      estimated: result.fallback,
    },
    fallback: result.fallback,
    degraded: result.degraded,
    sources: result.sources,
    checkedAt,
    telemetry: result.telemetry,
  };
}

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
        hotels: { status: "failed", options: [], checkedAt: null, note: "Sample data only.", estimated: true },
        transport: { status: "failed", options: [], checkedAt: null, note: "Sample data only.", estimated: true },
        food: { status: "failed", mustTry: [], days: [], checkedAt: null, note: "Sample data only.", estimated: true },
        fallback: true,
        degraded: true,
        sources: [],
        checkedAt: todayISO(),
        telemetry: { sections: ["hotels", "transport", "food"], tavilyCalls: 0, geminiCalls: 0, cacheHit: false, issues: ["mock mode"] },
      },
      { headers: NO_STORE },
    );
  }

  try {
    // A fresh budget for this request. It is never the plan's exhausted one.
    const config = llmConfig();
    const budget = createBudget("enrichment", config.maxEnrichmentCalls);
    const result = await runCombinedEnrichment(parsed.data, {
      budget,
      // Reuse the food names the plan already holds, so the deterministic
      // fallback never has to name a restaurant.
      foodNames: parsed.data.foodNames,
    });

    // One structured line per request (Part 2.5).
    console.info(
      `[enrich] sections=${result.telemetry.sections.join(",")} tavily=${result.telemetry.tavilyCalls} gemini=${result.telemetry.geminiCalls} hotels=${result.data.hotels.status} transport=${result.data.transport.status} food=${result.data.food.status} cache=${result.telemetry.cacheHit ? "hit" : "miss"} fallback=${result.fallback ? "yes" : "no"} issues=${result.telemetry.issues.slice(0, 2).join(" | ") || "none"}`,
    );

    return NextResponse.json(sectionResponse(result), { headers: NO_STORE });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
