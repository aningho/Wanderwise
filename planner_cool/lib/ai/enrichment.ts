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

function foodPreference(input: EnrichmentRequest): string {
  const value = input.foodPreference?.trim();
  return value && value !== "No preference" ? value.toLowerCase() : "";
}

/**
 * Search the priority domains first, then the fallbacks, then general search.
 * Results are merged and cached for 30 minutes by the Tavily client.
 */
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
      // The plan preload must not hold the itinerary for a slow search.
      timeoutMs: 8_000,
    });
    if (!research.cached && counter) counter.calls += 1;
    if (research.results.length) {
      // MakeMyTrip and other booking pages often expose very little in a
      // snippet. Extract adds real page text when the snippet is thin.
      const totalContent = research.results.reduce(
        (sum, result) => sum + result.content.length,
        0,
      );
      // A cached search already answered this query. Extracting again would be
      // a duplicate Tavily request on every repeated plan.
      if (!research.cached && totalContent < 600) {
        if (counter) counter.calls += 1;
        const extracted = await extractTavily(
          research.results.map((result) => result.url),
          8_000,
        );
        if (extracted.length) {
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
      }
      return research;
    }
  }

  return { queries: [query], results: [], sources: [], searchedAt: new Date().toISOString() };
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

  const fallbackResult = (degraded: boolean, issues: string[]): EnrichmentResult => {
    const fallback = buildFallbackEnrichment({
      request: input,
      research,
      // The plan's own food names are always available, even when the caller
      // did not pass an explicit list.
      foodNames: fallbackFoodNames,
    });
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
          status: fallback.food.length ? "degraded" : "failed",
          items: fallback.food,
          issues,
          mustTry: fallback.mustTry,
        },
        usable: Boolean(
          fallback.hotels.length || fallback.transport.length || fallback.food.length,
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
        issues,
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
      /**
       * Places food results. The model may pick from these names, so a food
       * stop is grounded in a real place rather than a search snippet alone.
       */
      placesFood: foodPlaces.slice(0, 20),
      /**
       * Research grouped by section instead of one flat pool.
       *
       * A single merged list of 29 unrelated pages made the model answer with
       * three empty sections: it could not tell hotel pages from train pages.
       */
      research: sectionResearch({ hotels, transport, food }),
    },
    /**
     * The cache key is deliberately model-independent but content-specific:
     * the same trip planned by a second user reuses this answer for free, while
     * a different group size, transport mode, food preference, age rule, budget
     * tier or set of Places food results gets its own entry.
     */
    cacheInput: {
      destination: destination(input).toLowerCase(),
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
      foodPlaceIds: foodPlaces
        .map((place) => place.placeId ?? place.name.trim().toLowerCase())
        .filter(Boolean)
        .sort(),
    },
    budget,
    maxOutputTokens: config.enrichment.maxOutputTokens,
    // Never cache an answer that carries no usable section.
    cacheWhen: (data) => sanitizeCombined(data).usable,
  });

  if (result.degraded) {
    return fallbackResult(true, [result.degradedReason ?? "degraded"]);
  }

  // Per-section validation. A bad hotel costs that hotel, never the request.
  const sanitized = sanitizeCombined(result.data);
  const issues = [
    ...sanitized.hotels.issues,
    ...sanitized.transport.issues,
    ...sanitized.food.issues,
  ];

  if (!sanitized.usable) {
    return fallbackResult(false, issues.length ? issues : ["empty model answer"]);
  }

  /**
   * Fill a section only when it has NO usable items at all. A `partial` section
   * already has real data and must keep it; replacing it with estimates would
   * throw away the live result.
   */
  const needsFallback =
    sanitized.hotels.items.length === 0 ||
    sanitized.transport.items.length === 0 ||
    (sanitized.food.items.length === 0 && (sanitized.food.mustTry.length === 0));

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
      sanitized.food.mustTry.length === 0 &&
      fallback.food.length
    ) {
      sanitized.food = {
        status: "degraded",
        items: fallback.food,
        mustTry: fallback.mustTry,
        issues: [],
      };
    }
  }

  return {
    data: sanitized,
    sources: merged.sources,
    research,
    fallback: needsFallback,
    degraded: false,
    telemetry: {
      sections: ["hotels", "transport", "food"],
      tavilyCalls,
      geminiCalls: 1,
      cacheHit: result.fromCache,
      issues,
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
  const food = foodPreference(input);
  const restrictions = [input.dietaryRestriction, input.allergies]
    .filter(Boolean)
    .join(" ");
  const city = destination(input);
  const wantsMany = (input.tripTargets?.foodCandidateTarget ?? 0) >= 12;
  return [
    `best ${food} restaurants ${city} price for two ${restrictions}`.replace(/\s+/g, " ").trim(),
    `street food ${city} famous dishes price ${monthYear(input)}`,
    // Longer trips need more candidates, so add the meal-specific searches.
    wantsMany ? `breakfast cafes sweet shops ${city} local dishes` : "",
    wantsMany ? `best dinner restaurants ${city} local thali ${restrictions}` : "",
  ]
    .map((query) => query.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

export async function researchForFood(
  input: EnrichmentRequest,
  counter?: TavilyCounter,
): Promise<ResearchResult> {
  const [restaurants, streetFood, breakfast, dinner] = queriesForFood(input);
  // Ask for more results on longer trips so ~30% extra candidates exist.
  const maxResults = (input.tripTargets?.foodCandidateTarget ?? 0) >= 12 ? 6 : 4;
  const groups = await Promise.all([
    researchWithFallback(
      restaurants,
      FOOD_DOMAINS.primary,
      FOOD_DOMAINS.fallback,
      maxResults,
      counter,
    ),
    researchWithFallback(
      streetFood,
      FOOD_DOMAINS.primary,
      FOOD_DOMAINS.fallback,
      maxResults,
      counter,
    ),
    breakfast
      ? researchWithFallback(breakfast, FOOD_DOMAINS.primary, FOOD_DOMAINS.fallback, 4, counter)
      : Promise.resolve(null),
    dinner
      ? researchWithFallback(dinner, FOOD_DOMAINS.primary, FOOD_DOMAINS.fallback, 4, counter)
      : Promise.resolve(null),
  ]);
  return mergeResearch(
    groups.filter((group): group is ResearchResult => group !== null),
  );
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
