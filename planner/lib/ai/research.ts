import { formatINR } from "@/lib/budget";
import { inferStartDate, parseDateOnly, todayISO } from "@/lib/dates";
import { searchTavily, type ResearchResult } from "@/lib/search/tavily";
import type { TripPlan } from "@/lib/schemas/plan";
import type { DestinationChoice, TripRequest } from "@/lib/schemas/tripRequest";

function monthYearFromDate(value?: string | null): string {
  const parsed = parseDateOnly(value) ?? parseDateOnly(todayISO());
  if (!parsed) return "";
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}

function monthYearForRequest(request: TripRequest): string {
  return monthYearFromDate(inferStartDate(request) ?? todayISO());
}

function daysFor(request: TripRequest): number {
  if (request.days) return request.days;
  const start = parseDateOnly(request.startDate);
  const end = parseDateOnly(request.endDate);
  if (start && end) {
    return Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1);
  }
  return 3;
}

function budgetPhrase(request: TripRequest): string {
  if (!request.budget) return "";
  return `under ${formatINR(request.budget)} ${
    request.budgetMode === "per_person" ? "per person" : "total"
  }`;
}

function interestsPhrase(request: TripRequest): string {
  return [
    ...(request.interests ?? []),
    request.specialInterests,
    request.uniqueTrip,
  ]
    .filter((value): value is string => Boolean(value && value.trim()))
    .join(", ")
    .slice(0, 240);
}

function unusualnessPhrase(request: TripRequest): string {
  const value = request.unusualness ?? 50;
  if (value >= 67) return "offbeat hidden-gem";
  if (value <= 33) return "popular well-connected";
  return "balanced";
}

export function queriesForDiscover(request: TripRequest): string[] {
  const days = daysFor(request);
  const dates = monthYearForRequest(request);
  const from = request.from ? `from ${request.from}` : "in India";
  const budget = budgetPhrase(request);
  const interests = interestsPhrase(request) || "nature, food and culture";
  const vibe = unusualnessPhrase(request);

  return [
    `${vibe} travel destinations ${from} for ${days} days in ${dates} ${budget} weather travel time`,
    `${interests} destinations India ${dates} entry prices local transport safety`,
  ]
    .map((query) => query.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

export function queriesForPlan(
  request: TripRequest,
  destination?: DestinationChoice,
): string[] {
  const name = destination?.name ?? request.to ?? "";
  const dates = monthYearForRequest(request);
  if (!name) {
    return [
      `best destinations in India for ${daysFor(request)} days in ${dates} ${
        interestsPhrase(request) || "nature food culture"
      }`,
      `India travel costs weather advisories ${dates}`,
    ];
  }

  const origin = request.from ? `from ${request.from} ` : "";
  return [
    `${name} official tourism attractions opening hours entry fees ${dates}`,
    `${name} weather forecast seasonal travel advisory ${dates}`,
    `${origin}to ${name} train flight bus travel time price`,
  ];
}

export function queriesForSafety(
  destination: string,
  startDate?: string,
): string[] {
  const dates = monthYearFromDate(startDate);
  return [
    `${destination} government travel advisory ${new Date().getFullYear()}`,
    `${destination} weather ${dates} warnings`,
    `${destination} emergency numbers hospitals local laws health`,
  ];
}

export function queriesForWhatIf(plan: TripPlan, change: string): string[] {
  const destination = plan.destination.name;
  const dates = monthYearFromDate(plan.facts.startDate);
  const lower = change.toLowerCase();
  const queries: string[] = [];

  if (/(rain|weather|monsoon|heat|storm|forecast|cold)/.test(lower)) {
    queries.push(`${destination} weather forecast ${dates}`);
  }
  if (/(train|bus|flight|transport|travel time|drive)/.test(lower)) {
    queries.push(`${destination} train bus flight travel options prices`);
  }
  if (/(budget|cheap|cost|price|hostel|hotel|homestay|accommodation|food)/.test(lower)) {
    queries.push(`${destination} budget hotels homestays food prices`);
  }
  if (/(open|opening|hours|ticket|entry|museum|attraction|closed)/.test(lower)) {
    queries.push(`${destination} attractions opening hours entry fees`);
  }

  return Array.from(new Set(queries)).slice(0, 2);
}

async function researchOrNull(queries: string[]): Promise<ResearchResult | null> {
  if (!queries.length || !process.env.TAVILY_API_KEY) return null;
  return searchTavily(queries);
}

export function researchForDiscover(request: TripRequest): Promise<ResearchResult | null> {
  return researchOrNull(queriesForDiscover(request));
}

export function researchForPlan(
  request: TripRequest,
  destination?: DestinationChoice,
): Promise<ResearchResult | null> {
  return researchOrNull(queriesForPlan(request, destination));
}

export function researchForSafety(
  destination: string,
  startDate?: string,
): Promise<ResearchResult | null> {
  return researchOrNull(queriesForSafety(destination, startDate));
}

export function researchForWhatIf(
  plan: TripPlan,
  change: string,
): Promise<ResearchResult | null> {
  return researchOrNull(queriesForWhatIf(plan, change));
}

/**
 * Two focused searches per city keeps a 6-stop multi-city plan at the
 * requested 12-Tavily-search ceiling.
 */
export function queriesForCityDays(
  request: TripRequest,
  city: string,
  country?: string | null,
): string[] {
  const dates = monthYearForRequest(request);
  const place = country ? `${city}, ${country}` : city;
  const nationality = request.documents?.nationality ?? "India";
  const international =
    Boolean(country) &&
    country?.toLowerCase() !== "india" &&
    nationality !== "India";
  return [
    `${place} official attractions opening hours ticket prices ${dates}`,
    international
      ? `${place} weather ${dates} visa entry requirements for ${nationality} passport`
      : `${place} weather ${dates} local transport safety`,
  ];
}

export async function researchForCityDays(
  request: TripRequest,
  city: string,
  country?: string | null,
): Promise<ResearchResult | null> {
  return researchOrNull(queriesForCityDays(request, city, country));
}
