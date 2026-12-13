import { money, roundMoney } from "@/lib/budget";
import type { Budget, Money } from "@/lib/schemas/plan";
import type { TripRequest } from "@/lib/schemas/tripRequest";
import type { TripTargets } from "@/lib/ai/trip-targets";
import {
  ACTIVITY_RANGE,
  HOTEL_NIGHT_RANGE,
  LOCAL_TRANSPORT_RANGE,
  MEAL_COST_RANGE,
  TRANSPORT_COST_RANGE,
  tierFor,
  type Tier,
} from "@/lib/enrichment/fallback";

/**
 * The "shopping and other" buffer is a percentage of the known subtotal, not a
 * guessed daily figure. 9% is the middle of the 8–10% planning range.
 */
export const MISC_BUFFER_RATE = 0.09;

/**
 * The budget is arithmetic, not a model answer.
 *
 * It used to arrive inside the AI plan object, so a plan written without it (or
 * a failed enrichment write-back) showed ₹0 while the traveller's own target
 * stayed visible. Every category now has a real number from one of three places,
 * in priority order:
 *
 *   1. `found`    — a live price the enrichment actually retrieved
 *   2. `estimate` — the static per-tier table in lib/enrichment/fallback.ts
 *   3. `na`       — nothing is known; the amount is 0 and the UI prints "—"
 *
 * A total is never printed when it would be a lie: `na` categories are excluded
 * from the sum and reported in `notes`.
 */

export type BudgetCategory = "stay" | "transport" | "food" | "activities" | "misc";

export const BUDGET_CATEGORIES: BudgetCategory[] = [
  "stay",
  "transport",
  "food",
  "activities",
  "misc",
];

export const CATEGORY_LABEL: Record<BudgetCategory, string> = {
  stay: "Accommodation",
  transport: "Transport",
  food: "Food",
  activities: "Activities",
  misc: "Shopping and other",
};

export type CategoryAmount = {
  category: BudgetCategory;
  amount: number;
  type: "found" | "estimate" | "na";
  /** Where a `found` number came from, when there is a URL. */
  source?: string;
  note?: string;
};

export type BudgetExtraInput = {
  label: string;
  amountPerPerson: number;
  type: "found" | "estimate" | "na";
  note?: string;
  source?: string;
};

export type BudgetExtraLine = {
  label: string;
  amount: number;
  type: "found" | "estimate" | "na";
  note?: string;
  source?: string;
};

export type BudgetComputation = {
  /** What the traveller typed in. Always shown, even with no enrichment. */
  totalBudget: number | null;
  targetMode?: "per_person" | "total" | null;
  breakdown: CategoryAmount[];
  extraLines?: BudgetExtraLine[];
  estimatedTotal: number;
  /** Positive means the estimate is over the traveller's budget. */
  overBy: number | null;
  remaining: number | null;
  perPersonPerDay: number | null;
  notes: string[];
  /** True while any category is still being calculated by a later stage. */
  calculating: boolean;
};

/** Anything the enrichment sections can contribute. Kept intentionally loose. */
export type BudgetInputs = {
  /** Cheapest usable per-night hotel price that was found. */
  hotelNightFound?: number | null;
  hotelNightSource?: string | null;
  hotelStars?: number | null;
  /** Cheapest usable intercity fare per person. */
  transportFound?: number | null;
  transportSource?: string | null;
  /** Average found meal price per person, if any. */
  mealFound?: number | null;
  mealSource?: string | null;
  mealEstimate?: number | null;
  mealEstimateSource?: string | null;
  /** True when a section reported no usable data at all. */
  hotelsMissing?: boolean;
  transportMissing?: boolean;
  foodMissing?: boolean;
};

function nightsFor(days: number): number {
  return Math.max(1, days - 1);
}

function roomsFor(people: number): number {
  return Math.max(1, Math.ceil(people / 2));
}

function pick(
  found: number | null | undefined,
  estimate: number,
): { amount: number; type: "found" | "estimate" } {
  if (typeof found === "number" && Number.isFinite(found) && found > 0) {
    return { amount: roundMoney(found), type: "found" };
  }
  return { amount: roundMoney(estimate), type: "estimate" };
}

/**
 * Compute the whole budget. Pure: same inputs, same numbers, no network.
 */
export function computeBudget(input: {
  request: TripRequest;
  targets: TripTargets;
  enrichment?: BudgetInputs;
  /**
   * Categories whose data has not arrived yet. They are reported as `na` with
   * a "Calculating…" note instead of a made-up number, and the UI prints "—"
   * (never ₹0). The default is empty, so a complete budget is unchanged.
   */
  pending?: BudgetCategory[];
  extras?: BudgetExtraInput[];
}): BudgetComputation {
  const { request, targets } = input;
  const enrichment = input.enrichment ?? {};
  const pending = new Set(input.pending ?? []);
  const days = Math.max(1, targets.days);
  const people = Math.max(1, request.people ?? 1);
  const nights = nightsFor(days);
  const rooms = roomsFor(people);
  const tier: Tier = tierFor(request.budgetStyle);
  const notes: string[] = [];

  const roundTrip = request.travelType !== "One Way";
  const mode = request.travelModes?.find((value) => value !== "No preference") ?? "Train";
  const transportRange = TRANSPORT_COST_RANGE[tier][
    (mode as keyof (typeof TRANSPORT_COST_RANGE)[Tier]) ?? "Train"
  ] ?? TRANSPORT_COST_RANGE[tier].Train;
  const perMeal = MEAL_COST_RANGE[tier];
  const perNight = HOTEL_NIGHT_RANGE[tier];

  // ---- Stay -------------------------------------------------------------
  const stayPerNight = pick(
    enrichment.hotelNightFound,
    (perNight.low + perNight.high) / 2,
  );
  const stayGroup = stayPerNight.amount * nights * rooms;
  if (!pending.has("stay")) {
    notes.push(
      stayPerNight.type === "found"
        ? "Accommodation uses a price found in the live search."
        : "Accommodation is an estimate for this trip's budget style; no live rate was available.",
    );
  }

  // ---- Transport ---------------------------------------------------------
  const legs = roundTrip ? 2 : 1;
  const transportPerPersonGh = pick(
    enrichment.transportFound,
    ((transportRange.low + transportRange.high) / 2) * legs,
  ).amount;
  const localPerDay = pick(
    null,
    (LOCAL_TRANSPORT_RANGE[tier].low + LOCAL_TRANSPORT_RANGE[tier].high) / 2,
  ).amount;
  const transportPerPerson = transportPerPersonGh + localPerDay * days;
  const transportGroup = transportPerPerson * people;
  if (!pending.has("transport")) {
    notes.push(
      enrichment.transportFound
        ? "Transport uses a fare found in the live search, plus a local-transport estimate."
        : "Transport is an estimate for this trip's budget style.",
    );
  }

  // ---- Food --------------------------------------------------------------
  const foundMeal =
    typeof enrichment.mealFound === "number" && enrichment.mealFound > 0
      ? enrichment.mealFound
      : null;
  const estimatedMeal =
    typeof enrichment.mealEstimate === "number" && enrichment.mealEstimate > 0
      ? enrichment.mealEstimate
      : null;
  const mealPerPerson = foundMeal ?? estimatedMeal ?? (perMeal.low + perMeal.high) / 2;
  const mealType = foundMeal !== null ? "found" : "estimate";
  const mealsPerDay = 3;
  const foodPerPerson = mealPerPerson * mealsPerDay * days;
  const foodGroup = foodPerPerson * people;
  if (!pending.has("food")) {
    notes.push(
      foundMeal !== null
        ? "Meals use an average price found in the live search."
        : estimatedMeal !== null
          ? "Meals use a country meal-cost estimate."
          : "Meals are an estimate from the trip's budget style.",
    );
  }

  // ---- Activities and misc ----------------------------------------------
  const activityPerPerson =
    ((ACTIVITY_RANGE[tier].low + ACTIVITY_RANGE[tier].high) / 2) * days;
  const activityGroup = roundMoney(activityPerPerson * people);
  const miscGroup = roundMoney(
    (stayGroup + transportGroup + foodGroup + activityGroup) * MISC_BUFFER_RATE,
  );

  const complete: CategoryAmount[] = [
    {
      category: "stay",
      amount: stayGroup,
      type: enrichment.hotelNightFound ? "found" : "estimate",
      source: enrichment.hotelNightFound ? (enrichment.hotelNightSource ?? undefined) : undefined,
      note: `${nights} night${nights === 1 ? "" : "s"} × ${rooms} room${rooms === 1 ? "" : "s"}`,
    },
    {
      category: "transport",
      amount: transportGroup,
      type: enrichment.transportFound ? "found" : "estimate",
      source: enrichment.transportFound ? (enrichment.transportSource ?? undefined) : undefined,
      note: `${roundTrip ? "return" : "one way"} plus local travel`,
    },
    {
      category: "food",
      amount: foodGroup,
      type: mealType,
      source:
        foundMeal !== null
          ? (enrichment.mealSource ?? undefined)
          : (enrichment.mealEstimateSource ?? undefined),
      note: `${mealsPerDay} meals a day`,
    },
    { category: "activities", amount: activityGroup, type: "estimate" },
    { category: "misc", amount: miscGroup, type: "estimate" },
  ];

  const breakdown: CategoryAmount[] = complete.map((line) =>
    pending.has(line.category)
      ? {
          category: line.category,
          amount: 0,
          type: "na" as const,
          note: "Calculating…",
        }
      : line,
  );

  const extraLines: BudgetExtraLine[] = (input.extras ?? []).map((extra) => ({
    label: extra.label,
    amount:
      extra.type === "na" || !Number.isFinite(extra.amountPerPerson)
        ? 0
        : roundMoney(Math.max(0, extra.amountPerPerson) * people),
    type: extra.type,
    ...(extra.note ? { note: extra.note } : {}),
    ...(extra.source ? { source: extra.source } : {}),
  }));

  const estimatedTotal =
    breakdown.reduce((sum, line) => sum + line.amount, 0) +
    extraLines.reduce((sum, line) => sum + line.amount, 0);
  const calculating = pending.size > 0;

  const target = typeof request.budget === "number" && request.budget > 0 ? request.budget : null;
  const targetIsPerPerson = request.budgetMode === "per_person";
  const comparableTarget = target === null ? null : targetIsPerPerson ? target * people : target;
  const overBy =
    comparableTarget === null
      ? null
      : estimatedTotal > comparableTarget
        ? estimatedTotal - comparableTarget
        : null;
  const remaining =
    comparableTarget === null
      ? null
      : Math.max(0, comparableTarget - estimatedTotal);

  return {
    totalBudget: target,
    targetMode: target === null ? null : targetIsPerPerson ? "per_person" : "total",
    breakdown,
    extraLines,
    estimatedTotal,
    overBy,
    remaining,
    perPersonPerDay: days > 0 ? roundMoney(estimatedTotal / people / days) : null,
    notes,
    calculating,
  };
}

/**
 * Adapt a computation to the `Budget` shape the plan and the UI already use.
 * Amounts in `breakdown` are group totals, so the per-person column is the group
 * total divided by the number of travellers.
 */
export function computationToBudget(
  computation: BudgetComputation,
  style: string,
  people: number,
): Budget {
  const travellers = Math.max(1, people);
  const lines = [
    ...computation.breakdown.map((entry) => ({
      category: CATEGORY_LABEL[entry.category],
      perPerson: money(entry.amount / travellers),
      groupTotal: money(entry.amount),
      priceStatus: entry.type,
      ...(entry.note ? { note: entry.note } : {}),
    })),
    ...(computation.extraLines ?? []).map((entry) => ({
      category: entry.label,
      perPerson: money(entry.amount / travellers),
      groupTotal: money(entry.amount),
      priceStatus: entry.type,
      ...(entry.note ? { note: entry.note } : {}),
    })),
  ];

  const perPersonSubtotal = lines.reduce((sum, line) => sum + line.perPerson.amount, 0);
  const groupSubtotal = lines.reduce((sum, line) => sum + line.groupTotal.amount, 0);
  const target = computation.totalBudget;

  return {
    style,
    currency: "INR",
    lines,
    totalPerPerson: money(perPersonSubtotal * 1.1),
    totalGroup: money(groupSubtotal * 1.1),
    emergencyReserve: money(perPersonSubtotal * 0.1),
    target,
    targetMode: computation.targetMode ?? (target === null ? null : "total"),
    status: computation.overBy !== null ? "over" : target === null ? "none" : "within",
    overBy: computation.overBy === null ? null : money(computation.overBy),
    cutCosts: [],
  };
}

/**
 * Read the traveller's budget from a form value that may arrive as a number, a
 * string with separators ("20,000"), or a rupee-prefixed string ("₹20000").
 */
export function parseBudgetInput(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) && value > 0 ? value : null;
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[₹,\s]/g, "").replace(/[^0-9.]/g, "");
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : null;
}

export type { Money };
