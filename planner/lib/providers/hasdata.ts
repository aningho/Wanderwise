import "server-only";

import { z } from "zod";

import { cacheKey, getCached, setCached } from "@/lib/ai/cache";
import { todayISO } from "@/lib/dates";

/**
 * HasData Google SERP / Flights adapter.
 *
 * IMPORTANT: HasData's documentation does not publish stable response
 * examples for every endpoint. The parsers below are tolerant and marked
 * "unverified against live data" until `scripts/probe-hasdata.ts` is run with
 * a real HASDATA_API_KEY. Unknown fields are ignored.
 */

const BASE = "https://api.hasdata.com";
const TIMEOUT_MS = 15_000;
const RETRY_DELAY_MS = 600;

export const HASDATA_CREDITS = {
  serpLight: 5,
  serpFull: 10,
  aiOverview: 10,
  flights: 15,
} as const;

type CreditStore = {
  total: number;
  byPlan: Map<string, number>;
};

const globalStore = globalThis as typeof globalThis & {
  __wanderwiseHasDataCredits?: CreditStore;
};
const creditStore =
  globalStore.__wanderwiseHasDataCredits ?? { total: 0, byPlan: new Map() };
globalStore.__wanderwiseHasDataCredits = creditStore;

export function recordHasDataCredits(credits: number, planId?: string): void {
  creditStore.total += credits;
  if (planId) {
    creditStore.byPlan.set(planId, (creditStore.byPlan.get(planId) ?? 0) + credits);
  }
  if (process.env.NODE_ENV !== "production") {
    console.info(
      `[WanderWise HasData] +${credits} credits (total ${creditStore.total}${
        planId ? `, plan ${planId}` : ""
      })`,
    );
  }
}

export function hasDataCreditsUsed(planId?: string): number {
  return planId ? creditStore.byPlan.get(planId) ?? 0 : creditStore.total;
}

export function isHasDataConfigured(): boolean {
  return Boolean(process.env.HASDATA_API_KEY);
}

function apiKey(): string {
  const key = process.env.HASDATA_API_KEY;
  if (!key) throw new Error("HASDATA_API_KEY is not configured.");
  return key;
}

async function getJson(path: string, params: Record<string, string | number | undefined>) {
  const url = new URL(path, BASE);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") url.searchParams.set(key, String(value));
  }

  const run = async () => {
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "x-api-key": apiKey(),
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!response.ok) {
      const error = new Error(`HasData ${response.status}`);
      (error as Error & { status?: number }).status = response.status;
      throw error;
    }
    return response.json() as Promise<unknown>;
  };

  try {
    return await run();
  } catch (error) {
    const status = (error as { status?: number }).status;
    if (status !== 429 && !(status && status >= 500)) throw error;
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    return run();
  }
}

const looseObject = z.record(z.string(), z.unknown());

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value.replace(/[^\d.-]/g, ""));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function urlOf(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export type SerpOrganicResult = {
  title: string;
  url: string;
  snippet: string;
};

export type SerpResult = {
  organic: SerpOrganicResult[];
  aiOverviewText: string | null;
  aiOverviewSources: Array<{ title: string; url: string }>;
  pageToken: string | null;
  raw: unknown;
};

function parseSerp(payload: unknown): SerpResult {
  const root = looseObject.safeParse(payload).success
    ? (payload as Record<string, unknown>)
    : {};
  const organicRaw =
    asArray(root.organic_results ?? root.organicResults).length
      ? asArray(root.organic_results ?? root.organicResults)
      : asArray((root.search_results as Record<string, unknown> | undefined)?.organic);
  const organic: SerpOrganicResult[] = [];
  for (const item of organicRaw) {
    const row = item as Record<string, unknown>;
    const url = urlOf(row.link ?? row.url ?? row.displayed_link);
    const title = text(row.title) ?? url;
    if (!url || !title) continue;
    organic.push({
      title,
      url,
      snippet: text(row.snippet ?? row.description) ?? "",
    });
  }

  const overview = (root.ai_overview ?? root.aiOverview) as Record<string, unknown> | undefined;
  const strings: string[] = [];
  function collect(value: unknown, depth = 0) {
    if (depth > 4) return;
    if (typeof value === "string") {
      const clean = text(value);
      if (clean && !/^https?:\/\//.test(clean)) strings.push(clean);
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((item) => collect(item, depth + 1));
      return;
    }
    if (value && typeof value === "object") {
      Object.values(value as Record<string, unknown>).forEach((item) =>
        collect(item, depth + 1),
      );
    }
  }
  if (overview) collect(overview, 0);

  const sources: Array<{ title: string; url: string }> = [];
  for (const item of asArray(overview?.references ?? overview?.sources)) {
    const row = item as Record<string, unknown>;
    const url = urlOf(row.url ?? row.link);
    if (url) sources.push({ title: text(row.title) ?? url, url });
  }

  return {
    organic: organic.slice(0, 10),
    aiOverviewText: strings.length ? strings.join(" ").slice(0, 1800) : null,
    aiOverviewSources: sources.slice(0, 5),
    pageToken: text(overview?.pageToken ?? overview?.page_token),
    raw: payload,
  };
}

export async function googleSerp(
  query: string,
  options: {
    location?: string;
    gl?: string;
    hl?: string;
    full?: boolean;
    num?: number;
    planId?: string;
  } = {},
): Promise<SerpResult> {
  const cache = cacheKey({
    provider: "hasdata-serp",
    query,
    ...options,
  });
  const cached = getCached<SerpResult>(cache);
  if (cached) return cached;

  const path = options.full
    ? "/scrape/google/serp"
    : "/scrape/google-light/serp";
  const payload = await getJson(path, {
    q: query,
    location: options.location,
    gl: options.gl,
    hl: options.hl,
    num: options.num ?? 10,
  });
  recordHasDataCredits(
    options.full ? HASDATA_CREDITS.serpFull : HASDATA_CREDITS.serpLight,
    options.planId,
  );
  const parsed = parseSerp(payload);
  setCached(cache, parsed, 30 * 60_000);
  return parsed;
}

export async function googleAiOverview(
  pageToken: string,
  options: { planId?: string } = {},
): Promise<{ text: string | null; sources: Array<{ title: string; url: string }> }> {
  const payload = await getJson("/scrape/google/ai-overview", { pageToken });
  recordHasDataCredits(HASDATA_CREDITS.aiOverview, options.planId);
  const serp = parseSerp({ aiOverview: payload });
  return { text: serp.aiOverviewText, sources: serp.aiOverviewSources };
}

export type HasDataFlight = {
  airline: string;
  flightNumber: string | null;
  departure: string | null;
  arrival: string | null;
  duration: string | null;
  stops: string | null;
  fare: number | null;
  bookingUrl: string | null;
};

function parseFlightItem(value: unknown): HasDataFlight | null {
  const row = value as Record<string, unknown>;
  if (!row || typeof row !== "object") return null;
  const legs = asArray(row.flights ?? row.legs);
  const first = (legs[0] ?? row) as Record<string, unknown>;
  const airline =
    text(row.airline ?? row.airlines ?? first.airline) ??
    text((asArray(first.airline)[0] as string | undefined) ?? null);
  const flightNumber = text(
    row.flight_number ?? row.flightNumber ?? first.flight_number ?? first.flightNumber,
  );
  const departure =
    text(row.departure_time ?? first.departure_time ?? first.departure) ??
    text((first.departure_airport as Record<string, unknown> | undefined)?.time);
  const arrival =
    text(row.arrival_time ?? first.arrival_time ?? first.arrival) ??
    text((first.arrival_airport as Record<string, unknown> | undefined)?.time);
  const durationMinutes = num(row.total_duration ?? row.duration ?? first.duration);
  const fare = num(
    typeof row.price === "object"
      ? (row.price as Record<string, unknown>)?.amount
      : row.price ?? row.fare,
  );
  const stopsNumber = num(row.stops ?? first.stops);
  const bookingUrl =
    urlOf(row.booking_url ?? row.bookingUrl) ??
    "https://www.google.com/travel/flights";

  if (!airline && !flightNumber) return null;
  return {
    airline: airline ?? "Airline",
    flightNumber,
    departure,
    arrival,
    duration:
      durationMinutes === null
        ? null
        : `${Math.floor(durationMinutes / 60)}h ${durationMinutes % 60}m`,
    stops:
      stopsNumber === null
        ? legs.length > 1
          ? `${legs.length - 1} stop(s)`
          : null
        : stopsNumber === 0
          ? "Non-stop"
          : `${stopsNumber} stop(s)`,
    fare,
    bookingUrl,
  };
}

export async function googleFlights(input: {
  departureId: string;
  arrivalId: string;
  outboundDate: string;
  returnDate?: string;
  type?: "oneWay" | "roundTrip" | "multiCity";
  planId?: string;
}): Promise<{ flights: HasDataFlight[]; raw: unknown }> {
  const cache = cacheKey({ provider: "hasdata-flights", ...input });
  const cached = getCached<{ flights: HasDataFlight[]; raw: unknown }>(cache);
  if (cached) return cached;

  const payload = await getJson("/scrape/google/flights", {
    departureId: input.departureId.toUpperCase(),
    arrivalId: input.arrivalId.toUpperCase(),
    outboundDate: input.outboundDate,
    returnDate: input.returnDate,
    type: input.type ?? "oneWay",
    currency: "INR",
  });
  recordHasDataCredits(HASDATA_CREDITS.flights, input.planId);

  const root = (looseObject.safeParse(payload).success
    ? payload
    : {}) as Record<string, unknown>;
  const rawFlights = [
    ...asArray(root.best_flights ?? root.bestFlights),
    ...asArray(root.other_flights ?? root.otherFlights),
    ...asArray(root.flights),
  ];
  const flights = rawFlights
    .map(parseFlightItem)
    .filter((flight): flight is HasDataFlight => Boolean(flight))
    .slice(0, 4);

  const result = { flights, raw: payload };
  setCached(cache, result, 60 * 60_000);
  return result;
}

export { todayISO };
