import { getTripTargets } from "@/lib/ai/trip-targets";
import type { EnrichmentRequest } from "@/lib/schemas/enrichment";
import type {
  FoodDay,
  FoodPlace,
  FoodResult,
  HotelOption,
  HotelsResult,
  TransportOption,
  TransportResult,
} from "@/lib/schemas/enrichment";
import type { TripPlan } from "@/lib/schemas/plan";
import type { TripRequest } from "@/lib/schemas/tripRequest";

async function postEnrichment<T>(
  url: string,
  body: EnrichmentRequest,
  signal?: AbortSignal,
): Promise<T> {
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
    // The friendly message below covers an empty response.
  }

  if (!response.ok) {
    const message =
      data && typeof data === "object" && "error" in data && typeof data.error === "string"
        ? data.error
        : `The details request failed (${response.status}).`;
    throw new Error(message);
  }

  return data as T;
}

export function enrichmentRequestFor(
  plan: TripPlan,
  request: TripRequest,
): EnrichmentRequest {
  // The same targets the planner uses, so the food search asks for about 30%
  // more candidates than the plan needs.
  const targets = getTripTargets({
    ...request,
    days: plan.facts.days,
  });

  return {
    destination: plan.destination.name,
    from: request.from,
    days: plan.facts.days,
    people: plan.facts.travellers,
    budget: request.budget,
    budgetMode: request.budgetMode,
    startDate: plan.facts.startDate ?? undefined,
    endDate: plan.facts.endDate ?? undefined,
    travelType: request.travelType,
    travelModes: request.travelModes,
    accommodation: request.accommodation,
    foodPreference: request.foodPreference,
    dietaryRestriction: request.health?.dietaryRestrictions,
    allergies: request.health?.allergies,
    peopleWithKids: request.extras?.withKids,
    peopleWithSeniors: request.extras?.withSeniors,
    pace: targets.pace,
    interests: request.interests,
    /**
     * Food places the plan already holds. The deterministic fallback may only
     * use a name that already exists, so this is where its names come from.
     */
    foodNames: plan.days
      .flatMap((day) => day.items)
      .filter((item) => item.type === "food")
      .map((item) => item.place.trim())
      .filter((name, index, list) => name.length > 0 && list.indexOf(name) === index)
      .slice(0, 24),
    tripTargets: {
      foodPerFullDay: targets.food.perFullDay,
      foodTarget: targets.food.target,
      foodCandidateTarget: targets.food.candidateTarget,
      ageRule: targets.ageRule,
      sightsPerDayMin: targets.sights.perDay.min,
      sightsPerDayMax: targets.sights.perDay.max,
    },
  };
}

/** Per-section status the UI renders directly. */
export type SectionStatus = "ready" | "partial" | "failed" | "degraded";

export type CombinedSection<T> = {
  status: SectionStatus;
  options: T[];
  checkedAt: string | null;
  note: string | null;
  estimated: boolean;
};

export type CombinedFoodSection = {
  status: SectionStatus;
  mustTry: string[];
  days: FoodDay[];
  checkedAt: string | null;
  note: string | null;
  estimated: boolean;
};

export type CombinedEnrichmentResponse = {
  hotels: CombinedSection<HotelOption>;
  transport: CombinedSection<TransportOption>;
  food: CombinedFoodSection;
  fallback: boolean;
  degraded: boolean;
  sources: { title: string; url: string }[];
  checkedAt: string;
  telemetry: {
    sections: string[];
    tavilyCalls: number;
    geminiCalls: number;
    cacheHit: boolean;
    issues: string[];
  };
};

/**
 * One request for all three sections. The UI loads enrichment lazily when the
 * traveller opens a section, so this is the normal entry point; the per-section
 * helpers below exist for a retry of a single card.
 */
export function runAllEnrichment(
  input: EnrichmentRequest,
  signal?: AbortSignal,
): Promise<CombinedEnrichmentResponse> {
  return postEnrichment<CombinedEnrichmentResponse>("/api/enrich/all", input, signal);
}

export function runHotels(
  input: EnrichmentRequest,
  signal?: AbortSignal,
): Promise<HotelsResult> {
  return postEnrichment<HotelsResult>("/api/enrich/hotels", input, signal);
}

export function runTransport(
  input: EnrichmentRequest,
  signal?: AbortSignal,
): Promise<TransportResult> {
  return postEnrichment<TransportResult>("/api/enrich/transport", input, signal);
}

export function runFood(
  input: EnrichmentRequest,
  signal?: AbortSignal,
): Promise<FoodResult> {
  return postEnrichment<FoodResult>("/api/enrich/food", input, signal);
}

export type { FoodPlace };
