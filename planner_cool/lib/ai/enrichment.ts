import { formatINR } from "@/lib/budget";
import { parseDateOnly, todayISO } from "@/lib/dates";
import { extractTavily, searchTavily, type ResearchResult } from "@/lib/search/tavily";
import {
  BUS_DOMAINS,
  FLIGHT_DOMAINS,
  FOOD_DOMAINS,
  HOTEL_DOMAINS,
  TRAIN_DOMAINS,
} from "@/lib/ai/sources";
import type { EnrichmentRequest } from "@/lib/schemas/enrichment";

const ENRICHMENT_TTL_MS = 30 * 60_000;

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
    });
    if (research.results.length) {
      // MakeMyTrip and other booking pages often expose very little in a
      // snippet. Extract adds real page text when the snippet is thin.
      const totalContent = research.results.reduce(
        (sum, result) => sum + result.content.length,
        0,
      );
      if (totalContent < 600) {
        const extracted = await extractTavily(research.results.map((result) => result.url));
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

export async function researchForHotels(input: EnrichmentRequest): Promise<ResearchResult> {
  const [first, second, third] = queriesForHotels(input);
  const groups = await Promise.all([
    researchWithFallback(first, HOTEL_DOMAINS.primary, HOTEL_DOMAINS.fallback),
    second
      ? researchWithFallback(second, HOTEL_DOMAINS.primary, HOTEL_DOMAINS.fallback, 4)
      : Promise.resolve(null),
    third
      ? researchWithFallback(third, HOTEL_DOMAINS.primary, HOTEL_DOMAINS.fallback, 3)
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

export async function researchForTransport(input: EnrichmentRequest): Promise<ResearchResult> {
  const queries = queriesForTransport(input);
  const groups = await Promise.all([
    queries.train.length
      ? researchWithFallback(queries.train.join(" "), TRAIN_DOMAINS.primary, TRAIN_DOMAINS.fallback)
      : Promise.resolve(null),
    queries.bus.length
      ? researchWithFallback(queries.bus.join(" "), BUS_DOMAINS.primary, BUS_DOMAINS.fallback)
      : Promise.resolve(null),
    queries.flight.length
      ? researchWithFallback(
          queries.flight.join(" "),
          FLIGHT_DOMAINS.primary,
          FLIGHT_DOMAINS.fallback,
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

export async function researchForFood(input: EnrichmentRequest): Promise<ResearchResult> {
  const [restaurants, streetFood, breakfast, dinner] = queriesForFood(input);
  // Ask for more results on longer trips so ~30% extra candidates exist.
  const maxResults = (input.tripTargets?.foodCandidateTarget ?? 0) >= 12 ? 6 : 4;
  const groups = await Promise.all([
    researchWithFallback(restaurants, FOOD_DOMAINS.primary, FOOD_DOMAINS.fallback, maxResults),
    researchWithFallback(streetFood, FOOD_DOMAINS.primary, FOOD_DOMAINS.fallback, maxResults),
    breakfast
      ? researchWithFallback(breakfast, FOOD_DOMAINS.primary, FOOD_DOMAINS.fallback, 4)
      : Promise.resolve(null),
    dinner
      ? researchWithFallback(dinner, FOOD_DOMAINS.primary, FOOD_DOMAINS.fallback, 4)
      : Promise.resolve(null),
  ]);
  return mergeResearch(
    groups.filter((group): group is ResearchResult => group !== null),
  );
}
