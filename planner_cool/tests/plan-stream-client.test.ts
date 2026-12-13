import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { streamPlan } from "@/lib/client/plan-stream";
import {
  applyPlanEvent,
  beginPlanRequest,
  endPlanRequest,
  planRequestInFlightCount,
  stageMessage,
  type LivePlanState,
} from "@/lib/client/use-plan-stream";
import { generateMockPlan } from "@/lib/mock/plan";
import { tripPlanSchema } from "@/lib/schemas/plan";

function savedPlan() {
  return tripPlanSchema.parse({
    ...generateMockPlan({ to: "Udaipur", days: 3, people: 2, budget: 20000 }, "Udaipur"),
    id: "trip-stream-1",
    createdAt: new Date().toISOString(),
  });
}

const meta = {
  degraded: false,
  llmReason: null,
  model: "gemini-3.5-flash-lite",
  cached: false,
  calls: { gemini: 2, tavily: 8, places: 1 },
  cache: { itinerary: false, enrichment: false },
  sections: {
    stay: { status: "ready" as const, source: "live" as const },
    transport: { status: "ready" as const, source: "live" as const },
    food: { status: "ready" as const, source: "live" as const },
  },
  timings: {},
  timeToFirstSectionMs: 1200,
  fallbackReasons: [],
};

function ndjson(events: unknown[]): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const event of events) {
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      }
      controller.close();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { "content-type": "application/x-ndjson; charset=utf-8" },
  });
}

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function emptyState(): LivePlanState {
  return {
    status: "idle",
    stages: {},
    places: null,
    stay: null,
    transport: null,
    food: null,
    itinerary: null,
    budget: null,
    plan: null,
    meta: null,
    error: "",
  };
}

describe("live plan client stream", () => {
  it("parses NDJSON events in order and resolves the final plan", async () => {
    const plan = savedPlan();
    const events = [
      { type: "stage", name: "places", status: "started" },
      { type: "heartbeat" },
      {
        type: "enrichment:stay",
        data: { options: [], note: null, checkedAt: "2026-12-13" },
        status: "ready",
        source: "live",
      },
      { type: "itinerary", days: plan.days },
      {
        type: "budget",
        budget: {
          totalBudget: 20000,
          breakdown: [],
          estimatedTotal: 18000,
          overBy: null,
          remaining: 2000,
          perPersonPerDay: 3000,
          notes: [],
          calculating: false,
        },
      },
      { type: "done", plan, meta },
    ];
    vi.stubGlobal("fetch", vi.fn(async () => ndjson(events)));

    const seen: string[] = [];
    const result = await streamPlan(
      { request: { to: "Udaipur", days: 3, people: 2 } },
      { onEvent: (event) => seen.push(event.type) },
    );

    expect(result.plan.id).toBe("trip-stream-1");
    expect(result.meta.calls.gemini).toBe(2);
    expect(seen).toContain("stage");
    expect(seen).toContain("enrichment:stay");
    expect(seen).toContain("itinerary");
    expect(seen).toContain("budget");
  });

  it("falls back to the non-streaming JSON when the host will not stream", async () => {
    const plan = savedPlan();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ plan, meta }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      ),
    );

    const seen: string[] = [];
    const result = await streamPlan(
      { request: { to: "Udaipur", days: 3, people: 2 } },
      { onEvent: (event) => seen.push(event.type) },
    );

    expect(result.plan.id).toBe("trip-stream-1");
    // The fallback replays the final data as events for the same reducer.
    expect(seen).toContain("itinerary");
    expect(seen).toContain("budget");
  });

  it("rejects on an error event instead of resolving a partial plan", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ndjson([{ type: "error", error: "boom" }])));

    await expect(
      streamPlan({ request: { to: "Udaipur" } }),
    ).rejects.toThrow("boom");
  });

  it("reduces events into live section state and a readable stage message", () => {
    let state = emptyState();
    state = applyPlanEvent(state, { type: "stage", name: "enriching", status: "started" });
    state = applyPlanEvent(state, {
      type: "enrichment:transport",
      data: { options: [], note: null, checkedAt: null },
      status: "degraded",
      source: "fallback",
    });

    expect(state.transport?.status).toBe("degraded");
    expect(state.transport?.source).toBe("fallback");
    expect(stageMessage(state.stages)).toMatch(/hotels, transport and food/i);
  });

  it("blocks a duplicate plan request while one is in flight", () => {
    expect(planRequestInFlightCount()).toBe(0);
    expect(beginPlanRequest("same-trip")).toBe(true);
    // A strict-mode remount, double click or tab switch cannot start a second.
    expect(beginPlanRequest("same-trip")).toBe(false);
    expect(planRequestInFlightCount()).toBe(1);
    endPlanRequest("same-trip");
    expect(planRequestInFlightCount()).toBe(0);
    // A later deliberate retry is allowed again.
    expect(beginPlanRequest("same-trip")).toBe(true);
    endPlanRequest("same-trip");
  });
});
