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
  return [
    `best ${styles} hotels ${destination(input)} ${perNightBudget(input)} ${monthYear(input)}`,
    `hotels near ${destination(input)} reviews rating price per night`,
  ].filter((query) => query.replace(/\s+/g, " ").trim().length > 0);
}

export async function researchForHotels(input: EnrichmentRequest): Promise<ResearchResult> {
  const [first, second] = queriesForHotels(input);
  const groups = await Promise.all([
    researchWithFallback(first, HOTEL_DOMAINS.primary, HOTEL_DOMAINS.fallback),
    second
      ? researchWithFallback(second, HOTEL_DOMAINS.primary, HOTEL_DOMAINS.fallback, 3)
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
  return [
    `best ${food} restaurants ${destination(input)} price for two ${restrictions}`.replace(/\s+/g, " ").trim(),
    `street food ${destination(input)} famous dishes price ${monthYear(input)}`,
  ];
}

export async function researchForFood(input: EnrichmentRequest): Promise<ResearchResult> {
  const [restaurants, streetFood] = queriesForFood(input);
  const groups = await Promise.all([
    researchWithFallback(restaurants, FOOD_DOMAINS.primary, FOOD_DOMAINS.fallback),
    researchWithFallback(streetFood, FOOD_DOMAINS.primary, FOOD_DOMAINS.fallback, 3),
  ]);
  return mergeResearch(groups);
}
