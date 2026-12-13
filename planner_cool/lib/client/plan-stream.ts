import type { BudgetComputation } from "@/lib/budget/compute";
import type { PlanMeta, PlanStreamEvent } from "@/lib/plan/generate";
import type { DestinationChoice, TripRequest } from "@/lib/schemas/tripRequest";
import type { PlanPlace, TripPlan } from "@/lib/schemas/plan";

export type PlanStreamBody = {
  request: TripRequest;
  destination?: DestinationChoice;
  budgetStyle?: string;
  reusePlan?: { placePool?: PlanPlace[] };
};

export type PlanStreamDone = {
  plan: TripPlan;
  meta: PlanMeta;
};

function parseError(body: unknown, status: number): Error {
  const message =
    body && typeof body === "object" && "error" in body && typeof body.error === "string"
      ? body.error
      : `The plan request failed (${status}). Please try again.`;
  return new Error(message);
}

/**
 * Read an NDJSON response line by line. A final `done` event carries the plan;
 * heartbeat events are ignored. A stream that opens but later fails rejects,
 * so the caller can keep whatever events already arrived.
 */
async function readNdjson(
  response: Response,
  onEvent: (event: PlanStreamEvent) => void,
): Promise<PlanStreamDone> {
  if (!response.body) throw new Error("The live plan stream was empty.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let done: PlanStreamDone | null = null;

  function handleLine(line: string) {
    const trimmed = line.trim();
    if (!trimmed) return;
    let event: PlanStreamEvent;
    try {
      event = JSON.parse(trimmed) as PlanStreamEvent;
    } catch {
      return;
    }
    if (event.type === "heartbeat") return;
    if (event.type === "error") throw new Error(event.error);
    if (event.type === "done") {
      done = { plan: event.plan, meta: event.meta };
      return;
    }
    onEvent(event);
  }

  while (true) {
    const { value, done: finished } = await reader.read();
    if (finished) break;
    buffer += decoder.decode(value, { stream: true });
    let index = buffer.indexOf("\n");
    while (index >= 0) {
      handleLine(buffer.slice(0, index));
      buffer = buffer.slice(index + 1);
      index = buffer.indexOf("\n");
    }
  }
  if (buffer.trim()) handleLine(buffer);
  if (!done) throw new Error("The live plan stream ended before the plan was ready.");
  return done;
}

/**
 * Ask for a live plan. When the host or a proxy refuses to stream, the same
 * POST is repeated without `stream=1` and the final JSON is used, so the
 * feature degrades to the old single-response behaviour.
 */
export async function streamPlan(
  body: PlanStreamBody,
  options: {
    signal?: AbortSignal;
    onEvent?: (event: PlanStreamEvent) => void;
  } = {},
): Promise<PlanStreamDone> {
  const onEvent = options.onEvent ?? (() => {});

  let response: Response;
  try {
    response = await fetch("/api/plan?stream=1", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/x-ndjson",
      },
      body: JSON.stringify(body),
      signal: options.signal,
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    return fallbackJson(body, options.signal, onEvent);
  }

  if (!response.ok) {
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      // The status-based message below is enough.
    }
    throw parseError(payload, response.status);
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/x-ndjson")) {
    return fallbackJson(body, options.signal, onEvent, response);
  }

  return readNdjson(response, onEvent);
}

async function fallbackJson(
  body: PlanStreamBody,
  signal: AbortSignal | undefined,
  onEvent: (event: PlanStreamEvent) => void,
  existing?: Response,
): Promise<PlanStreamDone> {
  const response =
    existing ??
    (await fetch("/api/plan?stream=0", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      signal,
    }));

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // Handled below.
  }
  if (!response.ok) throw parseError(payload, response.status);

  const result = payload as {
    plan?: TripPlan;
    meta?: PlanMeta;
  };
  if (!result.plan || !result.meta) {
    throw new Error("The plan response was incomplete. Please try again.");
  }

  // Replay the final data as the same events, so the UI's reducer needs no
  // separate non-streaming path.
  onEvent({ type: "itinerary", days: result.plan.days });
  onEvent({ type: "budget", budget: budgetFromPlan(result.plan) });
  return { plan: result.plan, meta: result.meta };
}

function budgetFromPlan(plan: TripPlan): BudgetComputation {
  const breakdown = plan.budget.lines.map((line) => {
    const key = line.category.toLowerCase();
    const category =
      key.includes("accommodation") || key.includes("stay")
        ? "stay"
        : key.includes("transport") || key.includes("travel")
          ? "transport"
          : key.includes("food") || key.includes("meal")
            ? "food"
            : key.includes("activit")
              ? "activities"
              : "misc";
    return {
      category: category as BudgetComputation["breakdown"][number]["category"],
      amount: line.groupTotal.amount,
      type: line.priceStatus ?? "estimate",
      note: undefined,
    };
  });
  const estimatedTotal = breakdown.reduce((sum, line) => sum + line.amount, 0);
  const target = plan.budget.target;
  const comparable = target;
  return {
    totalBudget: target,
    breakdown,
    estimatedTotal,
    overBy:
      comparable === null
        ? null
        : estimatedTotal > comparable
          ? estimatedTotal - comparable
          : null,
    remaining: comparable === null ? null : Math.max(0, comparable - estimatedTotal),
    perPersonPerDay: plan.facts.days
      ? Math.round(estimatedTotal / Math.max(1, plan.facts.travellers) / plan.facts.days)
      : null,
    notes: [],
    calculating: false,
  };
}
