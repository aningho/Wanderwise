import type {
  DiscoverResult,
  SafetyReport,
  TripPlan,
  WhatIfRequest,
} from "@/lib/schemas/plan";
import type {
  FoodEnrichment,
  HotelEnrichment,
  TransportEnrichment,
} from "@/lib/schemas/enrichment";
import type { WeatherResult } from "@/lib/schemas/weather";
import type { TripIdeasResponse } from "@/lib/schemas/multiCity";
import type { DestinationChoice, TripRequest } from "@/lib/schemas/tripRequest";

export type PlanResponse = {
  plan: TripPlan;
  generatedAt: string;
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

export function runPlan(
  request: TripRequest,
  destination?: DestinationChoice,
  budgetStyle?: string,
  signal?: AbortSignal,
): Promise<PlanResponse> {
  return postJson<PlanResponse>(
    "/api/plan",
    { request, destination, budgetStyle },
    signal,
  );
}

export function runWhatIf(
  input: WhatIfRequest,
  signal?: AbortSignal,
): Promise<WhatIfResponse> {
  return postJson<WhatIfResponse>("/api/whatif", input, signal);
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

export function runHotelEnrichment(
  request: TripRequest,
  plan: TripPlan,
  signal?: AbortSignal,
): Promise<HotelEnrichment> {
  return postJson<HotelEnrichment>(
    "/api/enrich/hotels",
    { request, plan },
    signal,
  );
}

export function runTransportEnrichment(
  request: TripRequest,
  plan: TripPlan,
  signal?: AbortSignal,
): Promise<TransportEnrichment> {
  return postJson<TransportEnrichment>(
    "/api/enrich/transport",
    { request, plan },
    signal,
  );
}

export function runFoodEnrichment(
  request: TripRequest,
  plan: TripPlan,
  signal?: AbortSignal,
): Promise<FoodEnrichment> {
  return postJson<FoodEnrichment>(
    "/api/enrich/food",
    { request, plan },
    signal,
  );
}

export function runWeatherEnrichment(
  request: TripRequest,
  plan: TripPlan,
  signal?: AbortSignal,
): Promise<WeatherResult> {
  return postJson<WeatherResult>(
    "/api/enrich/weather",
    { request, plan },
    signal,
  );
}

export function runIdeas(
  request: TripRequest,
  plan: TripPlan,
  signal?: AbortSignal,
): Promise<TripIdeasResponse> {
  return postJson<TripIdeasResponse>("/api/ideas", { request, plan }, signal);
}

export type QuickFacts = {
  available: boolean;
  text: string | null;
  sources: Array<{ title: string; url: string }>;
  checkedAt: string;
  note: string | null;
};

export function runQuickFacts(
  destination: string,
  location?: string,
  signal?: AbortSignal,
): Promise<QuickFacts> {
  return postJson<QuickFacts>(
    "/api/enrich/quick-facts",
    { destination, location },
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
