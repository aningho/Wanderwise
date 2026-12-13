import { NextResponse } from "next/server";

import { apiErrorResponse, applyRateLimit, NO_STORE, readJsonBody, validationError } from "@/lib/api";
import { AiError } from "@/lib/ai/errors";
import { isMockMode } from "@/lib/ai/gemini";
import { generateMockPlan } from "@/lib/mock/plan";
import type { PlacePoolItem } from "@/lib/places/types";
import { generatePlan, type PlanStreamEvent } from "@/lib/plan/generate";
import { tripPlanSchema } from "@/lib/schemas/plan";
import { planRequestSchema } from "@/lib/schemas/tripRequest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/**
 * The chain is time-boxed inside the gateway (LLM_CALL_DEADLINE_MS), Tavily
 * has its own timeout and Places is bounded per plan. 120s covers the worst
 * non-degraded path on a host with fluid compute. Keep this at or below the
 * host's own limit.
 */
export const maxDuration = 120;

const STREAM_CONTENT_TYPE = "application/x-ndjson; charset=utf-8";

function heartbeatMs(): number {
  const raw = Number(process.env.PLAN_STREAM_HEARTBEAT_MS ?? 10_000);
  return Number.isFinite(raw) ? Math.max(5_000, Math.min(30_000, raw)) : 10_000;
}

/** `?stream=1` or an NDJSON Accept header asks for live events. */
function wantsStream(request: Request): boolean {
  const flag = new URL(request.url).searchParams.get("stream");
  if (flag === "0" || flag === "false") return false;
  if (flag === "1" || flag === "true") return true;
  return (request.headers.get("accept") ?? "").includes("application/x-ndjson");
}

function streamError(error: unknown): string {
  if (error instanceof AiError) return error.message.slice(0, 300);
  return "Something went wrong while creating your plan. Please try again.";
}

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
  const reusePlacePool: PlacePoolItem[] = (parsed.data.reusePlan?.placePool ?? []).map(
    (place) => ({ ...place, types: [], primaryType: null }),
  );

  if (isMockMode()) {
    const plan = tripPlanSchema.parse(
      generateMockPlan(tripRequest, destination?.name ?? tripRequest.to),
    );
    const meta = {
      degraded: false,
      llmReason: null,
      model: null,
      cached: false,
      calls: { gemini: 0, tavily: 0, places: 0 },
      cache: { itinerary: false, enrichment: false },
      sections: {
        stay: { status: "failed" as const, source: "fallback" as const },
        transport: { status: "failed" as const, source: "fallback" as const },
        food: { status: "failed" as const, source: "fallback" as const },
      },
      timings: {},
      timeToFirstSectionMs: null,
      fallbackReasons: ["mock mode"],
    };

    if (!wantsStream(request)) {
      return NextResponse.json(
        { plan, generatedAt: new Date().toISOString(), mock: true, meta },
        { headers: NO_STORE },
      );
    }

    return ndjsonResponse((send) => {
      send({ type: "itinerary", days: plan.days });
      send({ type: "done", plan, meta });
    });
  }

  if (!wantsStream(request)) {
    try {
      const { plan, meta } = await generatePlan({
        tripRequest,
        destination,
        reusePlacePool,
        signal: request.signal,
      });
      return NextResponse.json(
        {
          plan,
          generatedAt: plan.createdAt,
          mock: false,
          meta,
        },
        { headers: NO_STORE },
      );
    } catch (error) {
      return apiErrorResponse(error);
    }
  }

  // A disconnect stops new model/search starts but lets in-flight calls finish,
  // so their results are still cached instead of wasted.
  const abort = new AbortController();
  const onAbort = () => abort.abort();
  if (request.signal.aborted) abort.abort();
  request.signal.addEventListener("abort", onAbort, { once: true });

  return ndjsonResponse(
    async (send) => {
      try {
        await generatePlan({
          tripRequest,
          destination,
          reusePlacePool,
          signal: abort.signal,
          emit: send,
        });
      } catch (error) {
        send({ type: "error", error: streamError(error) });
      } finally {
        request.signal.removeEventListener("abort", onAbort);
      }
    },
    () => abort.abort(),
  );
}

type Send = (event: PlanStreamEvent) => void;

/**
 * NDJSON with a heartbeat every 10 seconds. NDJSON is used instead of SSE
 * because it needs no special event framing on either side and survives the
 * same proxy buffering settings.
 */
function ndjsonResponse(
  run: (send: Send) => void | Promise<void>,
  onCancel?: () => void,
): Response {
  const encoder = new TextEncoder();
  let closed = false;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send: Send = (event) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          closed = true;
        }
      };

      const heartbeat = setInterval(() => {
        send({ type: "heartbeat" });
      }, heartbeatMs());

      try {
        await run(send);
      } finally {
        clearInterval(heartbeat);
        closed = true;
        try {
          controller.close();
        } catch {
          // The client may have closed the stream first.
        }
      }
    },
    cancel() {
      closed = true;
      onCancel?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": STREAM_CONTENT_TYPE,
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
      Connection: "keep-alive",
    },
  });
}
