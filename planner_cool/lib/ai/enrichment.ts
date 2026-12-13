import { formatINR } from "@/lib/budget";
import { parseDateOnly, todayISO } from "@/lib/dates";
import { extractTavily, searchTavily, type ResearchResult } from "@/lib/search/tavily";
import { callLLM } from "@/lib/llm/gateway";
import { createBudget, type CallBudget } from "@/lib/llm/budget";
import { llmConfig } from "@/lib/llm/config";
import { COMBINED_ENRICHMENT_PROMPT } from "@/lib/ai/prompts/enrichment";
import {
  BUS_DOMAINS,
  FLIGHT_DOMAINS,
  FOOD_DOMAINS,
  HOTEL_DOMAINS,
  TRAIN_DOMAINS,
} from "@/lib/ai/sources";
import {
  combinedEnrichmentSchema,
  type EnrichmentRequest,
} from "@/lib/schemas/enrichment";
import {
  sanitizeCombined,
  type SanitizedEnrichment,
  type SectionStatus,
} from "@/lib/enrichment/sanitize";
import { buildFallbackEnrichment, tierFor } from "@/lib/enrichment/fallback";
import { foodSourcePlan } from "@/lib/search/food-sources";
import { homeCurrency } from "@/lib/config/home";
import type { FoodCandidate, FoodSearchResult } from "@/lib/food/types";
import { getTripTargets, isArrivalDay, isDepartureDay } from "@/lib/ai/trip-targets";
import { placesConfig } from "@/lib/places/env";
import { getRateToInr, type RateInfo } from "@/lib/currency/rates";
import { BUDGET_SHARE } from "@/lib/budget/select";
import { allocateFood, type FoodAllocation, type FoodDayShape } from "@/lib/food/allocate";
import { resolveDestinationCountry } from "@/lib/geo/countries";
import type { CleanFoodCandidate } from "@/lib/schemas/enrichment";

const ENRICHMENT_TTL_MS = 30 * 60_000;

/** Research grouped by section, plus the number of real Tavily requests it cost. */
export type EnrichmentResearch = {
  hotels: ResearchResult | null;
  transport: ResearchResult | null;
  food: ResearchResult | null;
  merged: ResearchResult;
  tavilyCalls: number;
};

type TavilyCounter = { calls: number };

/** A Places food result, used to ground the food section without a Places payload. */
export type FoodPlaceHint = {
  name: string;
  placeId?: string | null;
  area?: string | null;
  cuisine?: string | null;
};

/**
 * The engine's answer, always populated.
 *
 * `data.usable` is the honest signal: a section with no usable items is `failed`,
 * and a section filled from the deterministic table is `degraded`. Never null,
 * so a caller cannot mistake "no model" for "nothing to show".
 */
export type EnrichmentResult = {
  data: SanitizedEnrichment;
  sources: ResearchResult["sources"];
  research: {
    hotels: ResearchResult | null;
    transport: ResearchResult | null;
    food: ResearchResult | null;
    merged: ResearchResult;
  };
  /** True when any section came from the deterministic table. */
  fallback: boolean;
  degraded: boolean;
  telemetry: {
    sections: string[];
    tavilyCalls: number;
    geminiCalls: number;
    cacheHit: boolean;
    issues: string[];
    placesFoodCalls: number;
    currencySource: "live" | "static" | null;
    currencyAsOf: string | null;
  };
};

function monthYear(input: EnrichmentRequest): string {
  const parsed = parseDateOnly(input.startDate) ?? parseDateOnly(todayISO());
  if (!parsed) return "";
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}

function nights(input: EnrichmentRequest): number {
  return Math.max(1, input.days - 1);
}

function perNightBudget(input: EnrichmentRequest): string {
  if (!input.budget) return "";
  const people = input.people ?? 1;
  const total =
    input.budgetMode === "per_person" ? input.budget * people : input.budget;
  const stayNights = nights(input) + 1;
  const perNight = Math.max(500, Math.round(total / stayNights));
  return `under ${formatINR(perNight)} per night`;
}

function destination(input: EnrichmentRequest): string {
  return input.destination.trim();
}

function origin(input: EnrichmentRequest): string {
  return input.from?.trim() || "India";
}

async function extractThinResearch(
  research: ResearchResult,
  counter?: TavilyCounter,
): Promise<ResearchResult> {
  const totalContent = research.results.reduce(
    (sum, result) => sum + result.content.length,
    0,
  );
  if (research.cached || totalContent >= 600) return research;

  if (counter) counter.calls += 1;
  const extracted = await extractTavily(
    research.results.map((result) => result.url),
    8_000,
  );
  if (!extracted.length) return research;

  const existing = new Map(research.results.map((result) => [result.url, result]));
  for (const item of extracted) {
    const current = existing.get(item.url);
    existing.set(
      item.url,
      current
        ? { ...current, content: `${current.content}\n${item.content}`.slice(0, 3200) }
        : item,
    );
  }
  const results = Array.from(existing.values());
  return {
    ...research,
    results,
    sources: results.map((result) => ({ title: result.title, url: result.url })),
  };
}

async function researchOne(
  query: string,
  domains: string[] | undefined,
  maxResults: number,
  counter?: TavilyCounter,
): Promise<ResearchResult> {
  const research = await searchTavily([query], {
    maxResults,
    includeDomains: domains?.length ? domains : undefined,
    ttlMs: ENRICHMENT_TTL_MS,
    timeoutMs: 8_000,
  });
  if (!research.cached && counter) counter.calls += 1;
  if (!research.results.length) return research;
  return extractThinResearch(research, counter);
}

async function researchWithFallback(
  query: string,
  primary: string[],
  fallback: string[],
  maxResults = 4,
  counter?: TavilyCounter,
): Promise<ResearchResult> {
  const attempts: string[][] = [];
  if (primary.length) attempts.push(primary);
  if (fallback.length) attempts.push(fallback);
  attempts.push([]);

  for (const domains of attempts) {
    const research = await searchTavily([query], {
      maxResults,
      includeDomains: domains.length ? domains : undefined,
      ttlMs: ENRICHMENT_TTL_MS,
      timeoutMs: 8_000,
    });
    if (!research.cached && counter) counter.calls += 1;
    if (research.results.length) return extractThinResearch(research, counter);
  }

  return { queries: [query], results: [], sources: [], searchedAt: new Date().toISOString() };
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  if (ms <= 0) return Promise.resolve(null);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch(() => {
        clearTimeout(timer);
        resolve(null);
      });
  });
}

function foodDayShapes(days: number): FoodDayShape[] {
  return Array.from({ length: Math.max(1, days) }, (_, index) => {
    const day = index + 1;
    return {
      day,
      availability: isArrivalDay(day, days)
        ? "arrival"
        : isDepartureDay(day, days)
          ? "departure"
          : "full",
    };
  });
}

function foodBudgetPerMeal(input: EnrichmentRequest): number | null {
  if (!input.budget) return null;
  const people = Math.max(1, input.people ?? 1);
  const total = input.budgetMode === "per_person" ? input.budget * people : input.budget;
  return (total * BUDGET_SHARE.food) / people / Math.max(1, input.days) / 3;
}

function tavilyFoodCandidate(candidate: CleanFoodCandidate): FoodCandidate {
  const price =
    candidate.priceLocal !== null && candidate.currency
      ? { min: candidate.priceLocal, currency: candidate.currency }
      : null;
  return {
    id: `tavily-${candidate.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    name: candidate.name,
    source: "tavily",
    area: candidate.area,
    cuisine: candidate.cuisine,
    priceLocal: price,
    priceUnit: candidate.priceUnit,
    priceStatus: price ? "found" : "na",
    dietaryTags: candidate.dietaryTags,
    sourceName: candidate.sourceName,
    sourceUrl: candidate.sourceUrl,
    checkedAt: candidate.checkedAt ?? todayISO(),
    signatureDishes: candidate.signatureDishes,
  };
}

function mergeFoodCandidates(
  google: FoodCandidate[],
  tavily: FoodCandidate[],
): FoodCandidate[] {
  const seen = new Set<string>();
  const merged: FoodCandidate[] = [];
  for (const candidate of [...google, ...tavily]) {
    const key = candidate.placeId ?? candidate.name.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push(candidate);
  }
  return merged;
}

/**
 * One Gemini call for all three enrichment sections, with per-section salvage.
 *
 * The Tavily searches stay separate and run in parallel: they hit different rate
 * limits, they are not the bottleneck, and each section needs its own domains.
 * Only the model call is merged, because the free tier limits requests per day.
 *
 * The budget is created HERE, not inherited from plan generation, so a plan that
 * spent its three calls cannot block enrichment.
 */
export async function runCombinedEnrichment(
  input: EnrichmentRequest,
  options: {
    budget?: CallBudget;
    foodNames?: string[];
    /** Places food results the plan already holds, used to ground the food section. */
    foodPlaces?: FoodPlaceHint[];
    foodCandidates?: FoodCandidate[];
    foodSearch?: Promise<FoodSearchResult>;
    foodWaitMs?: number;
    /** Research already started by the caller, so nothing is searched twice. */
    research?: EnrichmentResearch;
  } = {},
): Promise<EnrichmentResult> {
  const config = llmConfig();
  const budget = options.budget ?? createBudget("enrichment", config.maxEnrichmentCalls);

  const prepared = options.research ?? (await prepareEnrichmentResearch(input));
  const { hotels, transport, food, merged } = prepared;
  const tavilyCalls = prepared.tavilyCalls;
  const research = { hotels, transport, food, merged };
  const foodPlaces = options.foodPlaces ?? input.foodPlaces ?? [];

  /** The plan's own food names first, then Places food names, without repeats. */
  const fallbackFoodNames = Array.from(
    new Set(
      [
        ...(options.foodNames ?? input.foodNames ?? []),
        ...foodPlaces.map((place) => place.name),
      ]
        .map((name) => name.trim())
        .filter(Boolean),
    ),
  );

  const resolution = resolveDestinationCountry({
    destination: destination(input),
    country: input.country ?? null,
  });
  const localCurrency = (input.currency ?? resolution.currency ?? homeCurrency()).toUpperCase();
  const rate: RateInfo | null = await getRateToInr(localCurrency);
  const foodSearchResult = options.foodSearch
    ? await withTimeout(options.foodSearch, options.foodWaitMs ?? placesConfig().foodWaitMs)
    : null;
  const googleCandidates = foodSearchResult?.candidates ?? options.foodCandidates ?? [];
  const foodSearchIssues = foodSearchResult?.issue ? [foodSearchResult.issue] : [];
  const placesFoodCalls = foodSearchResult?.requestsUsed ?? 0;
  const targets = getTripTargets({
    days: input.days,
    people: input.people,
    pace: input.pace,
    interests: input.interests,
    health: {
      ageGroups: input.peopleWithKids
        ? ["Under 12"]
        : input.peopleWithSeniors
          ? ["60+"]
          : [],
    },
    extras: {
      withKids: input.peopleWithKids,
      withSeniors: input.peopleWithSeniors,
    },
  });
  const allocationDays = foodDayShapes(input.days);
  const budgetPerMealInr = foodBudgetPerMeal(input);
  const allocate = (
    tavilyCandidates: CleanFoodCandidate[],
    mustTry: string[],
  ): FoodAllocation =>
    allocateFood({
      candidates: mergeFoodCandidates(
        googleCandidates,
        tavilyCandidates.map(tavilyFoodCandidate),
      ),
      mustTry,
      days: allocationDays,
      targets,
      city: destination(input),
      countryName: input.country ?? resolution.countryName,
      currency: localCurrency,
      rate,
      budgetPerMealInr,
      foodPreference: input.foodPreference,
      dietaryRestriction: input.dietaryRestriction,
      allergies: input.allergies,
    });

  const fallbackResult = (
    degraded: boolean,
    issues: string[],
    mustTry: string[] = [],
  ): EnrichmentResult => {
    const fallback = buildFallbackEnrichment({
      request: input,
      research,
      foodNames: fallbackFoodNames,
    });
    const allocation =
      process.env.FOOD_ALLOCATOR === "off" ? null : allocate([], mustTry);
    const useFallbackNames = fallback.food.length > 0 && googleCandidates.length === 0;
    const foodItems = useFallbackNames
      ? fallback.food
      : allocation?.days.length
        ? allocation.days
        : fallback.food;
    const foodMustTry = useFallbackNames
      ? fallback.mustTry
      : allocation && allocation.mustTry.length
        ? allocation.mustTry
        : fallback.mustTry;
    const foodStatus = useFallbackNames
      ? "degraded"
      : allocation
        ? allocation.realCount > 0
          ? allocation.dishStopCount > 0
            ? "partial"
            : "ready"
          : "degraded"
        : fallback.food.length
          ? "degraded"
          : "failed";
    return {
      data: {
        hotels: {
          status: fallback.hotels.length ? "degraded" : "failed",
          items: fallback.hotels,
          issues,
        },
        transport: {
          status: fallback.transport.length ? "degraded" : "failed",
          items: fallback.transport,
          issues,
        },
        food: {
          status: foodStatus,
          items: foodItems,
          issues,
          mustTry: foodMustTry,
          candidates: [],
        },
        usable: Boolean(
          fallback.hotels.length || fallback.transport.length || foodItems.length,
        ),
      },
      sources: merged.sources,
      research,
      fallback: true,
      degraded,
      telemetry: {
        sections: ["hotels", "transport", "food"],
        tavilyCalls,
        geminiCalls: 0,
        cacheHit: false,
        issues: [...issues, ...foodSearchIssues],
        placesFoodCalls,
        currencySource: rate?.source ?? null,
        currencyAsOf: rate?.asOf ?? null,
      },
    };
  };

  if (!merged.results.length) {
    return fallbackResult(true, ["no Tavily results"]);
  }

  const result = await callLLM({
    task: "enrichment",
    schema: combinedEnrichmentSchema,
    systemPrompt: COMBINED_ENRICHMENT_PROMPT,
    payload: {
      destination: input.destination,
      from: input.from ?? null,
      days: input.days,
      people: input.people ?? 1,
      startDate: input.startDate ?? null,
      travelType: input.travelType ?? null,
      travelModes: input.travelModes ?? [],
      accommodation: input.accommodation ?? [],
      foodPreference: input.foodPreference ?? null,
      dietaryRestriction: input.dietaryRestriction ?? null,
      allergies: input.allergies ?? null,
      pace: input.pace ?? null,
      budget: input.budget ?? null,
      budgetMode: input.budgetMode ?? null,
      budgetStyle: input.budgetStyle ?? null,
      tripTargets: input.tripTargets ?? null,
      destinationCountry: input.country ?? null,
      localCurrency: input.currency ?? null,
      homeCurrency: homeCurrency(),
      research: sectionResearch({ hotels, transport, food }),
    },
    cacheInput: {
      destination: destination(input).toLowerCase(),
      country: input.country ?? null,
      localCurrency: input.currency ?? null,
      startDate: input.startDate ?? null,
      endDate: input.endDate ?? null,
      days: input.days,
      people: input.people ?? 1,
      travelType: input.travelType ?? null,
      travelModes: [...(input.travelModes ?? [])].sort(),
      accommodation: [...(input.accommodation ?? [])].sort(),
      foodPreference: input.foodPreference ?? null,
      dietaryRestriction: input.dietaryRestriction ?? null,
      allergies: input.allergies ?? null,
      ageRule: input.tripTargets?.ageRule ?? input.ageRule ?? null,
      budgetTier: tierFor(input.budgetStyle ?? input.accommodation?.join(" ")),
    },
    budget,
    maxOutputTokens: config.enrichment.maxOutputTokens,
    cacheWhen: (data) =>
      sanitizeCombined(data, { foodResearch: food }).usable,
  });

  if (result.degraded) {
    return fallbackResult(true, [result.degradedReason ?? "degraded"]);
  }

  const sanitized = sanitizeCombined(result.data, { foodResearch: food });
  const issues = [
    ...sanitized.hotels.issues,
    ...sanitized.transport.issues,
    ...sanitized.food.issues,
  ];

  if (!sanitized.usable) {
    return fallbackResult(
      false,
      issues.length ? issues : ["empty model answer"],
      sanitized.food.mustTry,
    );
  }

  /**
   * Fill a section only when it has NO usable items at all. A `partial` section
   * already has real data and must keep it; replacing it with estimates would
   * throw away the live result.
   */
  const needsFallback =
    sanitized.hotels.items.length === 0 ||
    sanitized.transport.items.length === 0 ||
    (sanitized.food.items.length === 0 &&
      sanitized.food.candidates.length === 0 &&
      sanitized.food.mustTry.length === 0);

  if (needsFallback) {
    const fallback = buildFallbackEnrichment({
      request: input,
      research,
      foodNames: fallbackFoodNames,
    });
    if (sanitized.hotels.items.length === 0 && fallback.hotels.length) {
      sanitized.hotels = { status: "degraded", items: fallback.hotels, issues: [] };
    }
    if (sanitized.transport.items.length === 0 && fallback.transport.length) {
      sanitized.transport = { status: "degraded", items: fallback.transport, issues: [] };
    }
    if (
      sanitized.food.items.length === 0 &&
      sanitized.food.candidates.length === 0 &&
      sanitized.food.mustTry.length === 0 &&
      fallback.food.length
    ) {
      sanitized.food = {
        status: "degraded",
        items: fallback.food,
        mustTry: fallback.mustTry,
        candidates: [],
        issues: [],
      };
    }
  }

  let allocation: FoodAllocation | null = null;
  const legacyFoodDays =
    sanitized.food.items.length > 0 && sanitized.food.candidates.length === 0;
  if (process.env.FOOD_ALLOCATOR !== "off" && !legacyFoodDays) {
    allocation = allocate(sanitized.food.candidates, sanitized.food.mustTry);
    sanitized.food = {
      status:
        allocation.realCount > 0
          ? allocation.dishStopCount > 0
            ? "partial"
            : "ready"
          : "degraded",
      items: allocation.days,
      mustTry: allocation.mustTry,
      candidates: sanitized.food.candidates,
      issues: sanitized.food.issues,
    };
  }

  return {
    data: sanitized,
    sources: merged.sources,
    research,
    fallback: needsFallback || Boolean(allocation && allocation.realCount === 0),
    degraded: false,
    telemetry: {
      sections: ["hotels", "transport", "food"],
      tavilyCalls,
      geminiCalls: 1,
      cacheHit: result.fromCache,
      issues: [...issues, ...foodSearchIssues],
      placesFoodCalls,
      currencySource: rate?.source ?? null,
      currencyAsOf: rate?.asOf ?? null,
    },
  };
}

/**
 * Research grouped by the section it belongs to, trimmed for a small prompt.
 * Each group keeps its most relevant results, so the model can tell hotel pages
 * from train pages without a 29-page wall of text.
 */
function sectionResearch(groups: {
  hotels: ResearchResult | null;
  transport: ResearchResult | null;
  food: ResearchResult | null;
}): Record<string, { title: string; url: string; content: string; date?: string }[]> {
  const pick = (group: ResearchResult | null, limit: number) =>
    (group?.results ?? []).slice(0, limit).map((result) => ({
      title: result.title,
      url: result.url,
      content: result.content.slice(0, 900),
      ...(result.publishedDate ? { date: result.publishedDate } : {}),
    }));

  return {
    hotels: pick(groups.hotels, 6),
    transport: pick(groups.transport, 6),
    food: pick(groups.food, 6),
  };
}

function mergeResearch(groups: ResearchResult[]): ResearchResult {
  const seen = new Set<string>();
  const results = [];
  for (const group of groups) {
    for (const result of group.results) {
      if (seen.has(result.url)) continue;
      seen.add(result.url);
      results.push(result);
    }
  }
  return {
    queries: groups.flatMap((group) => group.queries),
    results,
    sources: results.map((result) => ({ title: result.title, url: result.url })),
    searchedAt: new Date().toISOString(),
  };
}

export { mergeResearch };
export type { SectionStatus };

export function queriesForHotels(input: EnrichmentRequest): string[] {
  const styles = input.accommodation?.filter((style) => style !== "Any").join(" ") ?? "";
  const city = destination(input);
  return [
    `best ${styles} hotels ${city} ${perNightBudget(input)} ${monthYear(input)}`,
    // Ask for individual hotel pages. Listing pages ("Hotels in Goa") carry
    // almost no per-hotel detail, so the model cannot read a star category or
    // guest score from them. These queries surface real /hotels/*-details-*
    // pages, which is also where the direct MakeMyTrip link comes from.
    `makemytrip ${city} hotel details reviews "star hotel" rating`,
    `makemytrip ${city} hotel price per night reviews date`,
  ].filter((query) => query.replace(/\s+/g, " ").trim().length > 0);
}

export async function researchForHotels(
  input: EnrichmentRequest,
  counter?: TavilyCounter,
): Promise<ResearchResult> {
  const [first, second, third] = queriesForHotels(input);
  const groups = await Promise.all([
    researchWithFallback(first, HOTEL_DOMAINS.primary, HOTEL_DOMAINS.fallback, 4, counter),
    second
      ? researchWithFallback(second, HOTEL_DOMAINS.primary, HOTEL_DOMAINS.fallback, 4, counter)
      : Promise.resolve(null),
    third
      ? researchWithFallback(third, HOTEL_DOMAINS.primary, HOTEL_DOMAINS.fallback, 3, counter)
      : Promise.resolve(null),
  ]);
  return mergeResearch(groups.filter((group): group is ResearchResult => group !== null));
}

function wants(input: EnrichmentRequest, mode: string): boolean {
  const modes = input.travelModes ?? [];
  return modes.length === 0 || modes.includes("No preference") || modes.includes(mode);
}

export function queriesForTransport(input: EnrichmentRequest): {
  train: string[];
  bus: string[];
  flight: string[];
} {
  const to = destination(input);
  const from = origin(input);
  const date = monthYear(input);
  const round = input.travelType === "Round Trip";

  return {
    train: wants(input, "Train")
      ? [
          `${from} to ${to} trains fare sleeper 3AC ${date}`,
          round ? `${to} to ${from} return train fare ${date}` : "",
        ].filter(Boolean)
      : [],
    bus: wants(input, "Bus")
      ? [
          `${from} to ${to} bus fare AC sleeper ${date}`,
          round ? `${to} to ${from} return bus fare ${date}` : "",
        ].filter(Boolean)
      : [],
    flight: wants(input, "Flight")
      ? [
          `flights ${from} to ${to} fare ${date}`,
          round ? `return flights ${to} to ${from} fare ${date}` : "",
        ].filter(Boolean)
      : [],
  };
}

export async function researchForTransport(
  input: EnrichmentRequest,
  counter?: TavilyCounter,
): Promise<ResearchResult> {
  const queries = queriesForTransport(input);
  const groups = await Promise.all([
    queries.train.length
      ? researchWithFallback(
          queries.train.join(" "),
          TRAIN_DOMAINS.primary,
          TRAIN_DOMAINS.fallback,
          4,
          counter,
        )
      : Promise.resolve(null),
    queries.bus.length
      ? researchWithFallback(
          queries.bus.join(" "),
          BUS_DOMAINS.primary,
          BUS_DOMAINS.fallback,
          4,
          counter,
        )
      : Promise.resolve(null),
    queries.flight.length
      ? researchWithFallback(
          queries.flight.join(" "),
          FLIGHT_DOMAINS.primary,
          FLIGHT_DOMAINS.fallback,
          4,
          counter,
        )
      : Promise.resolve(null),
  ]);
  return mergeResearch(groups.filter((group): group is ResearchResult => group !== null));
}

export function queriesForFood(input: EnrichmentRequest): string[] {
  return foodSourcePlan({
    destination: destination(input),
    country: input.country ?? null,
    currency: input.currency ?? null,
    isForeign: input.isForeign,
    foodPreference: input.foodPreference,
    dietaryRestriction: input.dietaryRestriction,
    allergies: input.allergies,
    wantsMany: (input.tripTargets?.foodCandidateTarget ?? 0) >= 12,
    monthYear: monthYear(input),
  }).queries.map((item) => item.query);
}

export async function researchForFood(
  input: EnrichmentRequest,
  counter?: TavilyCounter,
): Promise<ResearchResult> {
  const plan = foodSourcePlan({
    destination: destination(input),
    country: input.country ?? null,
    currency: input.currency ?? null,
    isForeign: input.isForeign,
    foodPreference: input.foodPreference,
    dietaryRestriction: input.dietaryRestriction,
    allergies: input.allergies,
    wantsMany: (input.tripTargets?.foodCandidateTarget ?? 0) >= 12,
    monthYear: monthYear(input),
  });
  const maxResults = (input.tripTargets?.foodCandidateTarget ?? 0) >= 12 ? 6 : 4;
  const groups = await Promise.all(
    plan.queries.map((item) =>
      plan.mode === "india"
        ? researchWithFallback(
            item.query,
            FOOD_DOMAINS.primary,
            FOOD_DOMAINS.fallback,
            maxResults,
            counter,
          )
        : researchOne(item.query, item.domains, maxResults, counter),
    ),
  );
  return mergeResearch(groups);
}

/**
 * Run the three section searches ONCE and hand the result to the combined
 * enrichment call. The plan pipeline starts this at t0 so the searches overlap
 * with Places, OSRM and the optimizer; nothing is searched twice.
 */
export async function prepareEnrichmentResearch(
  input: EnrichmentRequest,
): Promise<EnrichmentResearch> {
  const counter: TavilyCounter = { calls: 0 };
  const [hotels, transport, food] = await Promise.all([
    researchForHotels(input, counter).catch(() => null),
    researchForTransport(input, counter).catch(() => null),
    researchForFood(input, counter).catch(() => null),
  ]);
  const merged = mergeResearch(
    [hotels, transport, food].filter((group): group is ResearchResult => group !== null),
  );
  return { hotels, transport, food, merged, tavilyCalls: counter.calls };
}
