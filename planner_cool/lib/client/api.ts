import type {
  DiscoverResult,
  PlanPlace,
  SafetyReport,
  TripPlan,
  WhatIfRequest,
} from "@/lib/schemas/plan";
import type { ExploreRequest, ExploreResponse } from "@/lib/explore/types";
import type { DestinationChoice, TripRequest } from "@/lib/schemas/tripRequest";

export type PlanResponse = {
  plan: TripPlan;
  generatedAt: string;
  mock: boolean;
  meta?: {
    degraded: boolean;
    llmReason: string | null;
    model?: string | null;
    cached?: boolean;
  };
};

export type EnhanceResponse = {
  plan: TripPlan;
  enhanced: boolean;
  note: string;
  mock: boolean;
};

export type WhatIfResponse = {
  plan: TripPlan;
  changed: string[];
  notes: string;
  generatedAt: string;
  mock: boolean;
};

export type SafetyResponse = {
  report: SafetyReport;
  generatedAt: string;
  mock: boolean;
};

async function postJson<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // The friendly message below covers an empty or non-JSON response.
  }

  if (!response.ok) {
    const message =
      data && typeof data === "object" && "error" in data && typeof data.error === "string"
        ? data.error
        : `The request failed (${response.status}). Please try again.`;
    throw new Error(message);
  }

  return data as T;
}

export function runDiscover(
  request: TripRequest,
  options: { exclude?: string[]; seed?: number; signal?: AbortSignal } = {},
): Promise<DiscoverResult> {
  return postJson<DiscoverResult>(
    "/api/discover",
    { request, exclude: options.exclude, seed: options.seed },
    options.signal,
  );
}

export function runExplore(
  input: ExploreRequest,
  signal?: AbortSignal,
): Promise<ExploreResponse> {
  return postJson<ExploreResponse>("/api/explore", input, signal);
}

export function runPlan(
  request: TripRequest,
  destination?: DestinationChoice,
  budgetStyle?: string,
  signal?: AbortSignal,
  reuse?: { placePool?: PlanPlace[] },
): Promise<PlanResponse> {
  return postJson<PlanResponse>(
    "/api/plan",
    { request, destination, budgetStyle, reusePlan: reuse },
    signal,
  );
}

export function runWhatIf(
  input: WhatIfRequest,
  signal?: AbortSignal,
): Promise<WhatIfResponse> {
  return postJson<WhatIfResponse>("/api/whatif", input, signal);
}

/**
 * Re-run only the text call on a degraded plan. The saved places, times and
 * routing matrix are reused, so this makes no Places or OSRM requests.
 */
export function runEnhance(
  plan: TripPlan,
  request: TripRequest,
  signal?: AbortSignal,
): Promise<EnhanceResponse> {
  return postJson<EnhanceResponse>("/api/plan/enhance", { plan, request }, signal);
}

export function runSafety(
  destination: string,
  startDate?: string,
  endDate?: string,
  signal?: AbortSignal,
): Promise<SafetyResponse> {
  return postJson<SafetyResponse>(
    "/api/safety",
    { destination, startDate, endDate },
    signal,
  );
}

/** Surprise Me deliberately ignores interests and other detailed preferences. */
export function surpriseRequest(request: TripRequest): TripRequest {
  return {
    mode: "surprise",
    from: request.from,
    startDate: request.startDate,
    endDate: request.endDate,
    days: request.days,
    budget: request.budget,
    budgetMode: request.budgetMode,
    people: request.people,
    unusualness: request.unusualness,
  };
}
