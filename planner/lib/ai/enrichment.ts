import { cacheKey, getCached, setCached } from "@/lib/ai/cache";
import { AiError } from "@/lib/ai/errors";
import { generateStructured, isMockMode } from "@/lib/ai/gemini";
import {
  categoryBookingUrl,
  ENRICHMENT_DOMAINS,
  HOTEL_TRAVEL_SITES,
  mergeSources,
  sourceNameFor,
} from "@/lib/ai/sources";
import { todayISO } from "@/lib/dates";
import { safeHttpUrl } from "@/lib/format";
import {
  googleFlights,
  googleSerp,
  isHasDataConfigured,
} from "@/lib/providers/hasdata";
import { airportGroundNote, resolveIata } from "@/lib/providers/iata";
import { resolveAirportsWithGemini } from "@/lib/ai/airportResolver";
import {
  foodAiSchema,
  hotelAiSchema,
  transportAiSchema,
  type Bus,
  type Flight,
  type FoodDay,
  type FoodEnrichment,
  type FoodPlace,
  type Hotel,
  type HotelEnrichment,
  type Train,
  type TransportEnrichment,
} from "@/lib/schemas/enrichment";
import type { Source, TripPlan } from "@/lib/schemas/plan";
import type { TripRequest } from "@/lib/schemas/tripRequest";
import {
  ENRICHMENT_TAVILY_TTL_MS,
  extractTavily,
  searchTavily,
  type ResearchResult,
  type TavilyResult,
} from "@/lib/search/tavily";

const CACHE_TTL_MS = 30 * 60_000;
const TRANSPORT_CACHE_TTL_MS = 60 * 60_000;
const MAX_RESULTS = 4;
const GEMINI_TIMEOUT_MS = 46_000;

const RULES = `You are WanderWise's live-details editor. Use ONLY the supplied Tavily research.
Never invent a hotel, restaurant, train, bus, flight, train number, star rating, review count, fare, price, area or source URL.
Every item must cite the exact source URL from the research. If a value is not present, return null or "NA".
Prices are in Indian rupees (INR). Use "found" only when the price is explicitly in the source, "estimate" when it is a clearly derived range, and "na" when unknown.
Write 2 or 3 very short, neutral review highlights, each prefixed "Pro:" or "Con:". Do not copy long review text.
Never call anything allergy-safe. Respect the traveller's diet, allergies, budget, group size and age groups.`;

function monthLabel(startDate?: string): string {
  if (!startDate) return "this year";
  const date = new Date(`${startDate}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "this year";
  return date.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}

function nightsFor(plan: TripPlan): number {
  // A 3-day trip is normally 2 hotel nights.
  return Math.max(1, (plan.facts.days || 1) - 1);
}

function perNightBudget(request: TripRequest, plan: TripPlan): number | null {
  if (!request.budget || request.budget <= 0) return null;
  const people = request.people ?? plan.facts.travellers ?? 1;
  const total = request.budgetMode === "per_person" ? request.budget * people : request.budget;
  return Math.max(500, Math.round((total * 0.45) / nightsFor(plan)));
}

function requestedModes(request: TripRequest): string[] {
  const modes = (request.travelModes ?? []).filter((mode) => mode !== "No preference");
  return modes.length ? modes : ["Train", "Bus", "Flight"];
}

function hotelQueries(request: TripRequest, plan: TripPlan): string[] {
  const destination = plan.destination.name;
  const month = monthLabel(plan.facts.startDate ?? request.startDate);
  const perNight = perNightBudget(request, plan);
  const style = (request.accommodation ?? [])
    .filter((item) => item !== "Any")
    .join(" ")
    .trim();

  return [
    `${style ? `${style} ` : ""}hotels in ${destination} ${month} price per night guest rating reviews`,
    perNight
      ? `hotels in ${destination} under ₹${perNight} per night ${month}`
      : `best hotels in ${destination} ${month} price per night reviews`,
    `${destination} hotels near the main attraction or city centre ${month}`,
    `${destination} ${style || "hostel OR homestay"} price per night ${month}`,
  ];
}

/**
 * One optional HasData SERP call adds Google's live snippets to the same
 * research object. It is capped at one call per enrichment and silently
 * skipped without a key or when HasData fails.
 */
async function addHasDataResearch(
  research: ResearchResult,
  query: string,
  planId?: string,
): Promise<void> {
  if (!isHasDataConfigured()) return;
  try {
    const serp = await googleSerp(query, {
      location: "India",
      gl: "in",
      hl: "en",
      planId,
    });
    const rows = serp.organic.map((result) => ({
      title: result.title,
      url: result.url,
      content: result.snippet,
    }));
    if (serp.aiOverviewText) {
      rows.push({
        title: "Google AI Overview",
        url: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
        content: serp.aiOverviewText,
      });
    }
    research.results.push(...rows);
    research.sources = mergeSources(
      research.sources,
      rows.map((result) => ({ title: result.title, url: result.url })),
    );
  } catch (error) {
    console.warn(
      "[WanderWise HasData SERP]",
      error instanceof Error ? error.message : error,
    );
  }
}

async function researchHotels(queries: string[]): Promise<ResearchResult> {
  const [openWeb, travelSites] = await Promise.all([
    searchTavily(queries.slice(0, 2), {
      maxResults: MAX_RESULTS,
      ttlMs: ENRICHMENT_TAVILY_TTL_MS,
    }),
    searchTavily(queries.slice(2), {
      includeDomains: [...HOTEL_TRAVEL_SITES],
      maxResults: MAX_RESULTS,
      ttlMs: ENRICHMENT_TAVILY_TTL_MS,
    }),
  ]);

  let results = uniqueResults([...openWeb.results, ...travelSites.results]);
  let sources = mergeSources(openWeb.sources, travelSites.sources);

  const totalContent = results.reduce((sum, result) => sum + result.content.length, 0);
  if (results.length && totalContent < 2200) {
    try {
      const extracted = await extractTavily(
        results.slice(0, 3).map((result) => result.url),
        { query: queries[0], ttlMs: ENRICHMENT_TAVILY_TTL_MS },
      );
      for (const extra of extracted) {
        const existing = results.find((result) => result.url === extra.url);
        if (existing) {
          existing.content = `${existing.content}\n${extra.content}`.slice(0, 6000);
        } else {
          results.push({
            title: sourceNameFor(extra.url),
            url: extra.url,
            content: extra.content,
          });
        }
      }
      results = uniqueResults(results);
      sources = mergeSources(
        sources,
        results.map((result) => ({ title: result.title, url: result.url })),
      );
    } catch {
      // Search snippets are still usable.
    }
  }

  return {
    queries: [...openWeb.queries, ...travelSites.queries],
    results,
    sources,
    searchedAt: new Date().toISOString(),
  };
}

function transportQueries(request: TripRequest, plan: TripPlan): string[] {
  const destination = plan.destination.name;
  const from = request.from?.trim();
  const route = from ? `${from} to ${destination}` : `how to reach ${destination}`;
  const month = monthLabel(plan.facts.startDate ?? request.startDate);
  const modes = requestedModes(request);
  const roundTrip = request.travelType === "Round Trip";
  const queries: string[] = [];

  if (modes.includes("Train")) {
    queries.push(`${route} train fare SL 3A 2A ${month}`);
  }
  if (modes.includes("Bus")) {
    queries.push(`${route} bus fare AC sleeper ${month}`);
  }
  if (modes.includes("Flight")) {
    queries.push(`${route} flight fare ${month}`);
  }
  if (roundTrip && from) {
    queries.push(`${destination} to ${from} return train bus flight fare ${month}`);
  }

  return queries.slice(0, 3);
}

function foodQueries(request: TripRequest, plan: TripPlan): string[] {
  const destination = plan.destination.name;
  const diet =
    request.health?.dietaryRestrictions && request.health.dietaryRestrictions !== "Any"
      ? request.health.dietaryRestrictions
      : request.foodPreference && request.foodPreference !== "No preference"
        ? request.foodPreference
        : "";
  return [
    `best ${diet ? `${diet} ` : ""}restaurants in ${destination} price for two reviews`,
    `famous street food in ${destination} local dishes price`,
  ];
}

function uniqueResults(results: TavilyResult[]): TavilyResult[] {
  const seen = new Set<string>();
  return results.filter((result) => {
    if (seen.has(result.url)) return false;
    seen.add(result.url);
    return true;
  });
}

function useful(research: ResearchResult): boolean {
  return research.results.length > 0 &&
    research.results.reduce((sum, result) => sum + result.content.length, 0) >= 350;
}

async function researchFor(
  queries: string[],
  priorityDomains: readonly string[],
  fallbackDomains: readonly string[],
  generalFallback = false,
): Promise<ResearchResult> {
  let results: TavilyResult[] = [];
  let usedQueries: string[] = [];
  let sources: Source[] = [];

  if (priorityDomains.length) {
    const primary = await searchTavily(queries, {
      includeDomains: [...priorityDomains],
      maxResults: MAX_RESULTS,
      ttlMs: ENRICHMENT_TAVILY_TTL_MS,
    });
    results = primary.results;
    usedQueries = primary.queries;
    sources = primary.sources;
  }

  if (!useful({ queries, results, sources, searchedAt: "" }) && fallbackDomains.length) {
    const fallback = await searchTavily(queries, {
      includeDomains: [...fallbackDomains],
      maxResults: MAX_RESULTS,
      ttlMs: ENRICHMENT_TAVILY_TTL_MS,
    });
    results = uniqueResults([...results, ...fallback.results]);
    usedQueries = fallback.queries;
    sources = mergeSources(sources, fallback.sources);
  }

  if (!useful({ queries, results, sources, searchedAt: "" }) && generalFallback) {
    const general = await searchTavily(queries, {
      maxResults: MAX_RESULTS,
      ttlMs: ENRICHMENT_TAVILY_TTL_MS,
    });
    results = uniqueResults([...results, ...general.results]);
    usedQueries = general.queries;
    sources = mergeSources(sources, general.sources);
  }

  const totalContent = results.reduce((sum, result) => sum + result.content.length, 0);
  if (results.length && totalContent < 1800) {
    try {
      const extracted = await extractTavily(
        results.slice(0, 2).map((result) => result.url),
        { query: queries[0], ttlMs: ENRICHMENT_TAVILY_TTL_MS },
      );
      for (const extra of extracted) {
        const existing = results.find((result) => result.url === extra.url);
        if (existing) {
          existing.content = `${existing.content}\n${extra.content}`.slice(0, 6000);
        } else {
          results.push({
            title: sourceNameFor(extra.url),
            url: extra.url,
            content: extra.content,
          });
        }
      }
      results = uniqueResults(results);
      sources = mergeSources(
        sources,
        results.map((result) => ({ title: result.title, url: result.url })),
      );
    } catch {
      // Extraction is optional. Search snippets are still usable.
    }
  }

  return {
    queries: usedQueries.length ? usedQueries : queries,
    results,
    sources,
    searchedAt: new Date().toISOString(),
  };
}

function normalizedUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const safe = safeHttpUrl(url);
  if (!safe) return null;
  try {
    const parsed = new URL(safe);
    return `${parsed.protocol}//${parsed.host.toLowerCase()}${parsed.pathname.replace(/\/$/, "")}${parsed.search}`;
  } catch {
    return null;
  }
}

function sourceMap(research: ResearchResult): Map<string, TavilyResult> {
  const map = new Map<string, TavilyResult>();
  for (const result of research.results) {
    const key = normalizedUrl(result.url);
    if (key && !map.has(key)) map.set(key, result);
  }
  return map;
}

function grounded(name: string, research: ResearchResult): boolean {
  const haystack = research.results.map((result) => result.content).join(" ").toLowerCase();
  const clean = name.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  if (!clean) return false;
  if (haystack.includes(clean)) return true;
  const words = clean.split(" ").filter((word) => word.length > 2);
  return words.length >= 2 && words.slice(0, 2).every((word) => haystack.includes(word));
}

function sourceDetails(
  research: ResearchResult,
  url: string | null,
): { sourceUrl: string; sourceName: string } | null {
  const key = normalizedUrl(url);
  if (!key) return null;
  const result = sourceMap(research).get(key);
  if (!result) return null;
  return {
    sourceUrl: result.url,
    sourceName: result.title || sourceNameFor(result.url),
  };
}

function priceStatusFor(value: string, price: number | null): "found" | "estimate" | "na" {
  if (price === null || !Number.isFinite(price) || price <= 0) return "na";
  return value === "found" ? "found" : "estimate";
}

function bookingFor(
  sourceUrl: string,
  mode: "hotels" | "trains" | "buses" | "flights",
): string {
  return safeHttpUrl(sourceUrl) ?? categoryBookingUrl(mode);
}

function mapMoney(value: number | null): number | null {
  return value === null || !Number.isFinite(value) ? null : Math.max(0, Math.round(value));
}

function fallbackHotel(note: string): HotelEnrichment {
  return {
    hotels: [],
    live: false,
    note,
    checkedAt: todayISO(),
    sources: [],
  };
}

function fallbackTransport(note: string): TransportEnrichment {
  return {
    trains: [],
    buses: [],
    flights: [],
    live: false,
    note,
    checkedAt: todayISO(),
    sources: [],
  };
}

function fallbackFood(note: string): FoodEnrichment {
  return {
    days: [],
    mustTry: [],
    live: false,
    note,
    checkedAt: todayISO(),
    sources: [],
  };
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new AiError("Live details took too long.", 504)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function generateWithRetry<T>(
  run: () => Promise<T>,
): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof AiError && error.status === 429) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      return run();
    }
    throw error;
  }
}

function basePayload(request: TripRequest, plan: TripPlan) {
  return {
    request: {
      from: request.from ?? null,
      to: plan.destination.name,
      startDate: plan.facts.startDate,
      endDate: plan.facts.endDate,
      days: plan.facts.days,
      people: plan.facts.travellers,
      budget: request.budget ?? null,
      budgetMode: request.budgetMode ?? null,
      travelType: request.travelType ?? null,
      travelModes: requestedModes(request),
      accommodation: request.accommodation ?? [],
      foodPreference: request.foodPreference ?? null,
      dietaryRestrictions: request.health?.dietaryRestrictions ?? null,
      allergies: request.health?.allergies ?? null,
      ageGroups: request.health?.ageGroups ?? [],
    },
    destination: {
      name: plan.destination.name,
      region: plan.destination.region,
      country: plan.destination.country,
    },
  };
}

export async function enrichHotels(
  request: TripRequest,
  plan: TripPlan,
): Promise<HotelEnrichment> {
  const key = cacheKey({ mode: "hotels", request: basePayload(request, plan) });
  const cached = getCached<HotelEnrichment>(key);
  if (cached) return cached;

  if (isMockMode()) {
    return fallbackHotel("Live hotel details are unavailable in mock mode. Use the estimate below.");
  }

  try {
    const queries = hotelQueries(request, plan);
    const research = await researchHotels(queries);
    await addHasDataResearch(
      research,
      `best hotels in ${plan.destination.name} price per night ${queries[0] ?? ""}`,
      plan.id,
    );
    if (!research.results.length) {
      return fallbackHotel("We couldn't find live hotel prices for this trip. Search on MakeMyTrip →");
    }

    const ai = await withTimeout(
      generateWithRetry(() =>
        generateStructured({
          schema: hotelAiSchema,
          systemPrompt: `${RULES}

You are filling the hotel section of a travel plan. Return up to 3 real hotels from the
open-web and travel-site research. Rank them by budget fit, accommodation style, location,
rating and the planned places. For each hotel include the name, stars (1-5 or null),
guestRating, reviewCount, area, pricePerNight, totalForStay (pricePerNight × ${nightsFor(plan)}
nights), priceStatus, amenities, 2-3 reviewHighlights prefixed "Pro:" or "Con:", bookingUrl,
sourceName, sourceUrl and checkedAt. Use the cheapest reliable source you actually found as
the main source. If the same hotel appears on other sites, list those real URLs in
alsoFoundOn. If a price or field is absent, use null/"NA"; never guess. Use the source's own
URL for bookingUrl. Do not invent deep links.`,
          payload: { ...basePayload(request, plan), nights: nightsFor(plan) },
          research,
          maxOutputTokens: 2600,
        }),
      ),
      GEMINI_TIMEOUT_MS,
    );

    const mapped = ai.data.hotels
      .filter((hotel) => grounded(hotel.name, research))
      .map((hotel) => {
        const source = sourceDetails(research, hotel.sourceUrl);
        if (!source) return null;
        const price = mapMoney(hotel.pricePerNight);
        const status = priceStatusFor(hotel.priceStatus, price);
        const alsoFoundOn = research.results
          .filter(
            (result) =>
              result.url !== source.sourceUrl &&
              result.content.toLowerCase().includes(hotel.name.toLowerCase()),
          )
          .map((result) => ({
            name: sourceNameFor(result.url),
            url: result.url,
          }))
          .slice(0, 4);
        return {
          ...hotel,
          stars:
            hotel.stars === null ? null : Math.min(5, Math.max(1, Math.round(hotel.stars))),
          guestRating:
            hotel.guestRating === null ? null : Math.round(hotel.guestRating * 10) / 10,
          reviewCount:
            hotel.reviewCount === null ? null : Math.max(0, Math.round(hotel.reviewCount)),
          pricePerNight: price,
          totalForStay:
            price === null ? null : Math.round(price * nightsFor(plan)),
          priceStatus: status,
          amenities: hotel.amenities.slice(0, 6),
          reviewHighlights: hotel.reviewHighlights.slice(0, 3),
          bookingUrl: bookingFor(source.sourceUrl, "hotels"),
          alsoFoundOn,
          sourceName: source.sourceName,
          sourceUrl: source.sourceUrl,
          checkedAt: todayISO(),
        } satisfies Hotel;
      })
      .filter((hotel) => hotel !== null);

    const seen = new Set<string>();
    const hotels = mapped
      .filter((hotel) => {
        const key = `${hotel.name.toLowerCase()}|${(hotel.area ?? "").toLowerCase()}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort(
        (a, b) =>
          (a.pricePerNight ?? Number.POSITIVE_INFINITY) -
            (b.pricePerNight ?? Number.POSITIVE_INFINITY) ||
          (b.guestRating ?? 0) - (a.guestRating ?? 0),
      )
      .slice(0, 3) as Hotel[];

    const result: HotelEnrichment = {
      hotels,
      live: hotels.length > 0,
      note: hotels.length
        ? `Live prices seen on ${todayISO()}. Confirm on the booking site before paying.`
        : "We couldn't find usable live hotel details. Search on MakeMyTrip →",
      checkedAt: todayISO(),
      sources: research.sources,
    };
    setCached(key, result, CACHE_TTL_MS);
    return result;
  } catch (error) {
    console.warn("[WanderWise enrich hotels]", error instanceof Error ? error.message : error);
    return fallbackHotel("Live hotel details are unavailable right now. Use the estimate below.");
  }
}

export async function enrichTransport(
  request: TripRequest,
  plan: TripPlan,
): Promise<TransportEnrichment> {
  const key = cacheKey({ mode: "transport", request: basePayload(request, plan) });
  const cached = getCached<TransportEnrichment>(key);
  if (cached) return cached;

  if (isMockMode()) {
    return fallbackTransport("Live transport details are unavailable in mock mode.");
  }

  try {
    const queries = transportQueries(request, plan);
    if (!queries.length) {
      return fallbackTransport("No intercity transport mode was selected.");
    }

    const modes = requestedModes(request);
    const priority = [
      ...(modes.includes("Train") ? ENRICHMENT_DOMAINS.trains.priority : []),
      ...(modes.includes("Bus") ? ENRICHMENT_DOMAINS.buses.priority : []),
      ...(modes.includes("Flight") ? ENRICHMENT_DOMAINS.flights.priority : []),
    ];
    const fallback = [
      ...(modes.includes("Train") ? ENRICHMENT_DOMAINS.trains.fallback : []),
      ...(modes.includes("Bus") ? ENRICHMENT_DOMAINS.buses.fallback : []),
      ...(modes.includes("Flight") ? ENRICHMENT_DOMAINS.flights.fallback : []),
    ];

    const research = await researchFor(queries, priority, fallback);
    if (modes.includes("Train")) {
      await addHasDataResearch(
        research,
        `${request.from ?? "India"} to ${plan.destination.name} train ticket fare`,
        plan.id,
      );
    }
    if (!research.results.length) {
      return fallbackTransport("Live transport details are unavailable right now.");
    }

    const ai = await withTimeout(
      generateWithRetry(() =>
        generateStructured({
          schema: transportAiSchema,
          systemPrompt: `${RULES}

You are filling the transport section. Return only real options from the research:
trains with name, number, departure, arrival, duration, runsOn and fare rows for SL/3A/2A/1A/CC
when found; buses with operator, type, times, fare and rating; flights only if Flight is selected.
Every fare must have a price and priceStatus. Include direction "outbound" and, for a round trip,
"return" where the research supports it. If a class or price is missing, use null/"NA".
Use the source URL for bookingUrl and sourceUrl. Do not invent train numbers or fares.`,
          payload: {
            ...basePayload(request, plan),
            roundTrip: request.travelType === "Round Trip",
            modes,
          },
          research,
          maxOutputTokens: 3000,
        }),
      ),
      GEMINI_TIMEOUT_MS,
    );

    const finalizeFare = (fare: { className: string; price: number | null; priceStatus: string }) => {
      const price = mapMoney(fare.price);
      return {
        ...fare,
        price,
        priceStatus: priceStatusFor(fare.priceStatus, price),
      };
    };

    const trains: Train[] = ai.data.trains
      .filter((train) => modes.includes("Train") && grounded(train.name, research))
      .map((train) => {
        const source = sourceDetails(research, train.sourceUrl);
        if (!source) return null;
        const fares = train.fares.map(finalizeFare);
        const cheapest = fares.find((fare) => fare.price !== null)?.price ?? null;
        return {
          ...train,
          fares,
          bookingUrl: bookingFor(source.sourceUrl, "trains"),
          sourceName: source.sourceName,
          sourceUrl: source.sourceUrl,
          checkedAt: todayISO(),
          priceStatus: priceStatusFor(train.priceStatus, cheapest),
        } satisfies Train;
      })
      .filter((train) => train !== null)
      .slice(0, 3) as Train[];

    const buses: Bus[] = ai.data.buses
      .filter((bus) => modes.includes("Bus") && grounded(bus.operator, research))
      .map((bus) => {
        const source = sourceDetails(research, bus.sourceUrl);
        if (!source) return null;
        const fare = mapMoney(bus.fare);
        return {
          ...bus,
          fare,
          rating: bus.rating === null ? null : Math.round(bus.rating * 10) / 10,
          bookingUrl: bookingFor(source.sourceUrl, "buses"),
          sourceName: source.sourceName,
          sourceUrl: source.sourceUrl,
          checkedAt: todayISO(),
          priceStatus: priceStatusFor(bus.priceStatus, fare),
        } satisfies Bus;
      })
      .filter((bus) => bus !== null)
      .slice(0, 3) as Bus[];

    const flights: Flight[] = ai.data.flights
      .filter((flight) => modes.includes("Flight") && grounded(flight.airline, research))
      .map((flight) => {
        const source = sourceDetails(research, flight.sourceUrl);
        if (!source) return null;
        const fare = mapMoney(flight.fare);
        return {
          ...flight,
          fare,
          bookingUrl: bookingFor(source.sourceUrl, "flights"),
          sourceName: source.sourceName,
          sourceUrl: source.sourceUrl,
          checkedAt: todayISO(),
          priceStatus: priceStatusFor(flight.priceStatus, fare),
        } satisfies Flight;
      })
      .filter((flight) => flight !== null)
      .slice(0, 3) as Flight[];

    // HasData Google Flights is an optional extra. It costs credits, so it runs
    // only when a flight mode is relevant and both airports are known. The
    // response parser is marked unverified until a live probe is run.
    const hasDataFlights: Flight[] = [];
    let fromAirport = resolveIata(request.from);
    let toAirport = resolveIata(plan.destination.name);
    let airportNotes = [
      airportGroundNote(request.from),
      airportGroundNote(plan.destination.name),
    ].filter((note): note is string => Boolean(note));
    const dateNote =
      request.startDate || plan.facts.startDate
        ? ""
        : `No trip dates were supplied, so the flight search used ${todayISO()} as a sample date.`;

    // Unknown places use Gemini only as a code resolver; codes are validated
    // against /^[A-Z]{3}$/ before any provider call.
    if (
      isHasDataConfigured() &&
      modes.includes("Flight") &&
      (!fromAirport || !toAirport) &&
      request.from
    ) {
      const resolved = await resolveAirportsWithGemini(request.from, plan.destination.name);
      if (resolved) {
        fromAirport = fromAirport ?? resolved.fromCode;
        toAirport = toAirport ?? resolved.toCode;
        airportNotes = [
          ...airportNotes,
          resolved.fromGroundTransfer,
          resolved.toGroundTransfer,
        ].filter((note): note is string => Boolean(note));
      }
    }

    if (isHasDataConfigured() && modes.includes("Flight") && fromAirport && toAirport) {
      try {
        const outboundDate =
          request.startDate ?? plan.facts.startDate ?? todayISO();
        const flightResult = await googleFlights({
          departureId: fromAirport,
          arrivalId: toAirport,
          outboundDate,
          returnDate:
            request.travelType === "Round Trip"
              ? request.endDate ?? plan.facts.endDate ?? undefined
              : undefined,
          type: request.travelType === "Round Trip" ? "roundTrip" : "oneWay",
          planId: plan.id,
        });
        for (const flight of flightResult.flights) {
          hasDataFlights.push({
            airline: flight.airline,
            flightNumber: flight.flightNumber,
            departure: flight.departure,
            arrival: flight.arrival,
            duration: flight.duration,
            stops: flight.stops,
            fare: flight.fare,
            bookingUrl: flight.bookingUrl,
            direction: "outbound",
            priceStatus: flight.fare === null ? "na" : "found",
            sourceName: "Google Flights via HasData",
            sourceUrl: "https://www.google.com/travel/flights",
            checkedAt: todayISO(),
          });
        }
      } catch (error) {
        console.warn(
          "[WanderWise HasData flights]",
          error instanceof Error ? error.message : error,
        );
      }
    }

    const seenFlights = new Set<string>();
    const allFlights = [...hasDataFlights, ...flights]
      .filter((flight) => {
        const key = `${flight.airline}|${flight.flightNumber ?? ""}`.toLowerCase();
        if (seenFlights.has(key)) return false;
        seenFlights.add(key);
        return true;
      })
      .slice(0, 3);
    const allSources = hasDataFlights.length
      ? mergeSources(research.sources, [
          { title: "Google Flights via HasData", url: "https://www.google.com/travel/flights" },
        ])
      : research.sources;

    const live = trains.length + buses.length + allFlights.length > 0;
    const result: TransportEnrichment = {
      trains,
      buses,
      flights: allFlights,
      live,
      note: `${
        live
          ? `Live options seen on ${todayISO()}. Confirm fares before booking.`
          : "We couldn't find usable live transport options. Use the estimate below."
      }${dateNote ? ` ${dateNote}` : ""}${airportNotes.length ? ` Airport transfers: ${Array.from(new Set(airportNotes)).join(" ")}` : ""}`,
      checkedAt: todayISO(),
      sources: allSources,
    };
    setCached(key, result, TRANSPORT_CACHE_TTL_MS);
    return result;
  } catch (error) {
    console.warn("[WanderWise enrich transport]", error instanceof Error ? error.message : error);
    return fallbackTransport("Live transport details are unavailable right now.");
  }
}

export async function enrichFood(
  request: TripRequest,
  plan: TripPlan,
): Promise<FoodEnrichment> {
  const key = cacheKey({ mode: "food", request: basePayload(request, plan) });
  const cached = getCached<FoodEnrichment>(key);
  if (cached) return cached;

  if (isMockMode()) {
    return fallbackFood("Live food details are unavailable in mock mode.");
  }

  try {
    const queries = foodQueries(request, plan);
    const research = await researchFor(
      queries,
      ENRICHMENT_DOMAINS.food.priority,
      ENRICHMENT_DOMAINS.food.fallback,
      true,
    );
    if (!research.results.length) {
      return fallbackFood("Live food details are unavailable right now.");
    }

    const ai = await withTimeout(
      generateWithRetry(() =>
        generateStructured({
          schema: foodAiSchema,
          systemPrompt: `${RULES}

You are filling the food section. Return one real place per meal per day where found; use only
the supplied research. Include restaurant/street-food/cafe/dhaba/sweet-shop type, area, cuisine,
vegFriendly (yes/no/unknown), famousFor (what to order), typicalPrice, priceNote (per dish or for
two), priceStatus, rating, mapsLink, sourceName, sourceUrl and checkedAt. If a meal is unknown,
use null. Add 3-5 local mustTry dishes that appear in the research. Never claim allergy safety.
Respect the diet and allergies in the payload.`,
          payload: basePayload(request, plan),
          research,
          maxOutputTokens: 3000,
        }),
      ),
      GEMINI_TIMEOUT_MS,
    );

    const finalizePlace = (place: FoodPlace | null): FoodPlace | null => {
      if (!place) return null;
      if (!grounded(place.name, research)) return null;
      const source = sourceDetails(research, place.sourceUrl);
      if (!source) return null;
      const price = mapMoney(place.typicalPrice);
      return {
        ...place,
        typicalPrice: price,
        priceStatus: priceStatusFor(place.priceStatus, price),
        famousFor: place.famousFor.slice(0, 4),
        rating: place.rating === null ? null : Math.round(place.rating * 10) / 10,
        mapsLink: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          `${place.name} ${plan.destination.name}`,
        )}`,
        sourceName: source.sourceName,
        sourceUrl: source.sourceUrl,
        checkedAt: todayISO(),
      };
    };

    const days: FoodDay[] = ai.data.days.map((day) => ({
      day: day.day,
      breakfast: finalizePlace(day.breakfast),
      lunch: finalizePlace(day.lunch),
      dinner: finalizePlace(day.dinner),
      snacks: finalizePlace(day.snacks),
    }));

    const places = days.flatMap((day) =>
      [day.breakfast, day.lunch, day.dinner, day.snacks].filter(
        (place): place is FoodPlace => Boolean(place),
      ),
    );

    const result: FoodEnrichment = {
      days,
      mustTry: ai.data.mustTry.filter((dish) => grounded(dish, research)).slice(0, 5),
      live: places.length > 0,
      note: places.length
        ? `Live food details seen on ${todayISO()}. Confirm prices and ingredients with the venue.`
        : "We couldn't find usable live food details. Use the suggestions below.",
      checkedAt: todayISO(),
      sources: research.sources,
    };
    setCached(key, result, CACHE_TTL_MS);
    return result;
  } catch (error) {
    console.warn("[WanderWise enrich food]", error instanceof Error ? error.message : error);
    return fallbackFood("Live food details are unavailable right now.");
  }
}
