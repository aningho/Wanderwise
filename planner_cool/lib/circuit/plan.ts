import { randomUUID } from "node:crypto";

import { getTripTargets } from "@/lib/ai/trip-targets";
import { homeCountry } from "@/lib/config/home";
import { passportReminder, visaNoteFor } from "@/lib/entry/visa";
import { ITINERARY_PROMPT } from "@/lib/ai/prompts/itinerary";
import { computeBudget, computationToBudget } from "@/lib/budget/compute";
import { buildDegradedPlan } from "@/lib/itinerary/degraded-plan";
import { assembleDays, textByPlaceId } from "@/lib/itinerary/assemble";
import { compactTripInput, estimateCompactTokens } from "@/lib/itinerary/compact-input";
import { callLLM } from "@/lib/llm/gateway";
import { createBudget } from "@/lib/llm/budget";
import { llmConfig } from "@/lib/llm/config";
import {
  buildPlannedDays,
  fetchTouristFirstPage,
  publicPool,
} from "@/lib/places/build-plan";
import { placesConfig } from "@/lib/places/env";
import { cleanPlaces, mergeIntoPool } from "@/lib/places/clean";
import {
  balanceDayTiers,
  gemCount,
  hiddenGemQuery,
} from "@/lib/places/discovery";
import { searchText } from "@/lib/places/google-client";
import { CAPACITY_BY_PACE } from "@/lib/places/request-plan";
import type { PlacePoolItem, PlannedDay, TripShape } from "@/lib/places/types";
import { applyDayRouting } from "@/lib/routing/day-routing";
import { distanceKm } from "@/lib/geo/airports";
import { airportByIata, homeAirportFromText } from "@/lib/geo/airports";
import {
  countryByIso2,
  findCountry,
  type CountryRecord,
} from "@/lib/geo/countries";
import { geocodeCity } from "@/lib/geo/geocode";
import { normalizePlanContent } from "@/lib/planNormalize";
import { googleFlightsUrl } from "@/lib/transport/links";
import { getIntercityOptions } from "@/lib/transport/orchestrator";
import { transportConfig } from "@/lib/transport/config";
import {
  itineraryTextSchema,
  ITINERARY_MAX_OUTPUT_TOKENS,
  textGaps,
  textIsUsable,
  type ItineraryText,
} from "@/lib/schemas/itinerary-text";
import { tripPlanSchema, type DayPlan, type TripPlan, type TripPlanContent } from "@/lib/schemas/plan";
import type { TripRequest } from "@/lib/schemas/tripRequest";
import type { GeneratePlanResult, PlanMeta, PlanStreamEvent } from "@/lib/plan/generate";
import type { CircuitCity, CircuitPlanData } from "@/lib/circuit/types";
import { circuitCitiesForPlan, optimizeCircuit, type OptimizeOptions } from "@/lib/circuit/optimize";
import { suggestCircuit } from "@/lib/circuit/suggest";

type CityDay = {
  day: number;
  city: CircuitCity;
  availability: "full" | "arrival" | "departure";
  transfer: boolean;
  capacity: number;
};

function dateForDay(start: string | undefined, day: number): string | null {
  if (!start) return null;
  const date = new Date(`${start}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  date.setUTCDate(date.getUTCDate() + day - 1);
  return date.toISOString().slice(0, 10);
}

function fitCitiesToDays(cities: CircuitCity[], days: number): CircuitCity[] {
  const order = cities.map((city) => ({ ...city }));
  const maxCities = Math.max(1, Math.min(6, days - 1));
  while (order.length > maxCities) {
    if (maxCities <= 1) order.splice(1);
    else order.splice(order.length - 2, 1);
  }
  if (!order.length) return order;

  const targetNights = Math.max(1, days - 1);
  let sum = order.reduce((total, city) => total + city.nights, 0);
  while (sum > targetNights) {
    let index = -1;
    for (let cursor = order.length - 1; cursor >= 0; cursor -= 1) {
      if (order[cursor].nights > 1) {
        index = cursor;
        break;
      }
    }
    if (index < 0) break;
    order[index].nights -= 1;
    sum -= 1;
  }
  while (sum < targetNights) {
    order[order.length - 1].nights += 1;
    sum += 1;
  }
  return order;
}

export function buildCityDays(
  cities: CircuitCity[],
  days: number,
  pace: string,
): CityDay[] {
  const result: CityDay[] = [];
  let day = 1;

  cities.forEach((city, cityIndex) => {
    const isLast = cityIndex === cities.length - 1;
    const count = isLast ? city.nights + 1 : city.nights;
    for (let index = 0; index < count && day <= days; index += 1) {
      const availability =
        day === 1 ? "arrival" : day === days ? "departure" : "full";
      const transfer = cityIndex > 0 && index === 0;
      const capacity =
        availability !== "full"
          ? 2
          : transfer
            ? 1
            : CAPACITY_BY_PACE[pace as keyof typeof CAPACITY_BY_PACE] ?? CAPACITY_BY_PACE.Balanced;
      result.push({ day, city, availability, transfer, capacity });
      day += 1;
    }
  });

  while (day <= days) {
    const last = cities[cities.length - 1];
    if (!last) break;
    result.push({
      day,
      city: last,
      availability: day === days ? "departure" : "full",
      transfer: false,
      capacity: day === days ? 2 : CAPACITY_BY_PACE.Balanced,
    });
    day += 1;
  }
  return result;
}

function shapeFor(days: CityDay[]): TripShape {
  return {
    days: days.map((day) => ({
      day: day.day,
      availability: day.availability,
      touristPlaces: day.capacity,
      extras: [],
    })),
    notes: "A multi-city circuit.",
  };
}

async function citiesFromStops(
  stops: { city: string; nights: number }[],
  country: CountryRecord,
): Promise<CircuitCity[]> {
  const cities: CircuitCity[] = [];
  for (let index = 0; index < stops.length; index += 1) {
    const stop = stops[index];
    const geocoded = await geocodeCity(stop.city, country.iso2);
    if (!geocoded) continue;
    cities.push({
      name: geocoded.name,
      nights: stop.nights,
      role: index === 0 ? "hub" : "culture",
      whyThisMix: `A requested stop in ${country.name}.`,
      famousAnchors: [],
      gemThemes: ["Neighbourhood backstreets", "Local food markets"],
      countryIso2: geocoded.countryIso2 || country.iso2,
      lat: geocoded.lat,
      lng: geocoded.lng,
    });
  }
  return cities;
}

export async function circuitCountryFor(
  request: TripRequest,
): Promise<CountryRecord | null> {
  const explicit = findCountry(request.to);
  if (explicit) return explicit;

  const firstStop = request.stops?.[0]?.city;
  if (firstStop) {
    const geocoded = await geocodeCity(firstStop);
    if (geocoded?.countryIso2) return countryByIso2(geocoded.countryIso2);
  }
  return null;
}

function flightLeg(input: {
  fromName: string;
  toName: string;
  fromIata: string | null;
  toIata: string | null;
  date?: string;
}) {
  return {
    from: input.fromName,
    to: input.toName,
    fromIata: input.fromIata,
    toIata: input.toIata,
    status: "na" as const,
    fareInr: null,
    link: googleFlightsUrl({
      from: input.fromName,
      to: input.toName,
      ...(input.fromIata ? { fromIata: input.fromIata } : {}),
      ...(input.toIata ? { toIata: input.toIata } : {}),
      ...(input.date ? { date: input.date } : {}),
    }),
    note: "No live fare was loaded. Search the current schedule and price before booking.",
  };
}

function travelHops(
  day: PlannedDay,
): { from: string; to: string; minutes: number }[] {
  const places = day.places.filter((place) => place.location);
  const hops: { from: string; to: string; minutes: number }[] = [];
  for (let index = 0; index + 1 < places.length; index += 1) {
    const from = places[index];
    const to = places[index + 1];
    if (!from.location || !to.location) continue;
    const km = distanceKm(from.location, to.location);
    const minutes = Math.max(5, Math.round((km * 1.4) / 30 * 60 + 5));
    hops.push({ from: from.placeId, to: to.placeId, minutes });
  }
  return hops;
}

function planDayTravel(content: TripPlanContent, planned: PlannedDay[]): TripPlanContent {
  const minutesByDay = new Map(
    planned.map((day) => [
      day.day,
      travelHops(day).reduce((sum, hop) => sum + hop.minutes, 0),
    ]),
  );
  return {
    ...content,
    days: content.days.map((day) => ({
      ...day,
      dayTravelMinutes: minutesByDay.get(day.day) ?? 0,
      city: planned.find((item) => item.day === day.day)?.city,
    })),
  };
}

export async function generateCircuitPlan(input: {
  tripRequest: TripRequest;
  country: CountryRecord;
  emit?: (event: PlanStreamEvent) => void;
  signal?: AbortSignal;
}): Promise<GeneratePlanResult | null> {
  const startedAt = Date.now();
  const emit = input.emit ?? (() => {});
  const request = input.tripRequest;
  const country = input.country;
  const targets = getTripTargets(request);
  const config = llmConfig();
  const timings: Record<string, number> = {};
  const fallbackReasons: string[] = [];

  const circuitBudget = createBudget("circuit", 1);
  let cities =
    request.stops && request.stops.length >= 2
      ? await citiesFromStops(request.stops, country)
      : [];

  let suggestionNotes = "";
  let circuitCalls = 0;
  if (cities.length < 2) {
    const suggestion = await suggestCircuit({
      country,
      days: targets.days,
      month: request.startDate?.slice(0, 7),
      pace: targets.pace,
      interests: request.interests ?? [],
      discoveryMode: request.discoveryMode ?? "balanced",
      budget: circuitBudget,
    });
    cities = suggestion.cities;
    suggestionNotes = suggestion.notes;
    circuitCalls = suggestion.geminiCalls;
  }

  cities = fitCitiesToDays(cities, targets.days);
  if (cities.length < 1) return null;

  const transport = transportConfig();
  const options: OptimizeOptions = {
    allowOpenJaw: request.allowDifferentArrivalDeparture !== false,
    bestOrder: request.bestOrder !== false,
    maxAirportKm: transport.airportMaxKm,
    openJawPenaltyMinutes: transport.openJawPenaltyMinutes,
    region: country.region,
    countryIso2: country.iso2,
    ...(request.startDate ? { date: request.startDate } : {}),
  };
  const optimization = optimizeCircuit(cities, options);
  const order = fitCitiesToDays(
    optimization.order.map((city) => ({
      ...city,
      airport: city.airport ?? null,
    })),
    targets.days,
  ).filter((city) => city.nights > 0);
  if (!order.length) return null;

  const arrivalName =
    order.find((city) => city.name === optimization.arrival)?.name ?? order[0].name;
  const departureName =
    order.find((city) => city.name === optimization.departure)?.name ??
    order[order.length - 1].name;
  const circuit: CircuitPlanData = {
    cities: circuitCitiesForPlan(order),
    arrival: arrivalName,
    departure: departureName,
    openJaw: optimization.openJaw && arrivalName !== departureName,
    totalIntercityMinutes: optimization.totalIntercityMinutes,
  };
  emit({
    type: "circuit",
    cities: order.map((city) => ({
      name: city.name,
      nights: city.nights,
      airport: city.airport ?? null,
      role: city.role,
    })),
    arrival: circuit.arrival,
    departure: circuit.departure,
    openJaw: circuit.openJaw,
  });

  const intercity = await getIntercityOptions(optimization.legs);
  emit({ type: "intercity", legs: intercity.legs });
  timings.circuit = Date.now() - startedAt;

  const cityDays = buildCityDays(order, targets.days, targets.pace);
  const plannedDays: PlannedDay[] = [];
  const placesConfigured = placesConfig();
  let placesRequests = 0;
  let osrmCalls = 0;
  let fallback: "none" | "partial" | "full" = "none";

  for (const city of order) {
    const daysForCity = cityDays.filter((item) => item.city.name === city.name);
    if (!daysForCity.length) continue;

    let pool: PlacePoolItem[] = [];
    if (
      placesConfigured.apiKey &&
      placesRequests < placesConfigured.intlMaxRequestsPerPlan &&
      !input.signal?.aborted
    ) {
      const outcome = await fetchTouristFirstPage({
        request,
        destination: { name: city.name, country: country.name },
        signal: input.signal,
      });
      placesRequests += outcome.requestsUsed;
      pool = [...outcome.pool].sort(
        (a, b) => (a.rank ?? Number.MAX_SAFE_INTEGER) - (b.rank ?? Number.MAX_SAFE_INTEGER),
      );
    }

    const discoveryMode = request.discoveryMode ?? "balanced";
    const neededPlaces = daysForCity.reduce((sum, day) => sum + day.capacity, 0);
    const neededGems = Math.ceil(neededPlaces * (discoveryMode === "gems" ? 0.6 : 0.35));
    if (
      discoveryMode !== "famous" &&
      placesConfigured.apiKey &&
      placesRequests < placesConfigured.intlMaxRequestsPerPlan &&
      pool.length > 0 &&
      gemCount(pool) < neededGems &&
      !input.signal?.aborted
    ) {
      try {
        const gems = await searchText({
          textQuery: hiddenGemQuery(city.name),
          signal: input.signal,
          kind: "tourist",
        });
        placesRequests += 1;
        pool = cleanPlaces(mergeIntoPool(pool, gems.places), {
          want: neededPlaces,
          minRating: placesConfigured.minRating,
          minReviews: placesConfigured.minReviews,
        }).places;
      } catch {
        fallbackReasons.push(`lesser-known places ${city.name}: unavailable`);
      }
    }

    const shape = shapeFor(daysForCity);
    const built = buildPlannedDays(shape, pool, new Map(), discoveryMode);
    let days: PlannedDay[] = balanceDayTiers(built.days, discoveryMode).map((day) => ({
      ...day,
      city: city.name,
      transferMinutes: cityDays.find((item) => item.day === day.day)?.transfer
        ? intercity.legs.find((leg) => leg.to === city.name)?.options[0]?.durationMinutes
        : undefined,
    }));

    if (days.some((day) => day.places.length > 0) && !input.signal?.aborted) {
      try {
        const routed = await applyDayRouting({
          planned: days,
          shape: days.map((day) => ({
            day: day.day,
            availability: day.availability,
            touristPlaces: day.places.length,
            startMinutes: day.availability === "arrival" ? 11 * 60 : 8 * 60 + 30,
          })),
          interests: request.interests ?? [],
          pace: targets.pace,
        });
        days = routed.days.map((day) => ({ ...day, city: city.name }));
        if (routed.log.source === "osrm" || routed.log.source === "mixed") osrmCalls += 1;
      } catch (error) {
        fallbackReasons.push(
          `routing ${city.name}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    plannedDays.push(...days);
  }

  plannedDays.sort((a, b) => a.day - b.day);
  const hasPlaces = plannedDays.some((day) => day.places.length > 0);
  if (!hasPlaces) fallback = "full";
  else if (plannedDays.some((day) => day.places.length === 0)) fallback = "partial";

  const dates = new Map<number, string | null>(
    plannedDays.map((day) => [day.day, dateForDay(request.startDate, day.day)]),
  );
  const travelByDay = new Map(
    plannedDays.map((day) => [day.day, travelHops(day)]),
  );
  const circuitName = `${country.name}: ${order.map((city) => city.name).join(" → ")}`;

  const compact = compactTripInput({
    plannedDays,
    targets,
    interests: request.interests ?? [],
    travelByDay,
    dates,
    notes: [
      `Circuit: ${order.map((city) => city.name).join(" -> ")}.`,
      `Intercity legs: ${intercity.legs
        .map((leg) => `${leg.from} to ${leg.to} (${leg.options[0]?.durationMinutes ?? "?"} min)`)
        .join("; ")}.`,
      "Do not change the stop order, the places or the travel durations.",
    ],
  });

  const itineraryBudget = createBudget(
    "circuit-itinerary",
    Math.max(1, config.maxCallsPerPlan - circuitBudget.used),
  );
  let itineraryText: ItineraryText | null = null;
  let textMeta = {
    modelUsed: null as string | null,
    fromCache: false,
    degraded: false,
    reason: null as string | null,
  };
  let itineraryCalls = 0;

  if (hasPlaces && !input.signal?.aborted) {
    const expected = new Map<number, string[]>(
      plannedDays.map((day) => [day.day, day.places.map((place) => place.placeId)]),
    );
    const result = await callLLM({
      task: "itinerary",
      schema: itineraryTextSchema,
      systemPrompt: ITINERARY_PROMPT,
      payload: compact,
      cacheInput: {
        placeIds: expected,
        pace: targets.pace,
        interests: (request.interests ?? []).slice().sort(),
        dates,
        circuit: order.map((city) => city.name),
      },
      maxOutputTokens: ITINERARY_MAX_OUTPUT_TOKENS,
      tokenEstimate: estimateCompactTokens(compact),
      budget: itineraryBudget,
      validate: textIsUsable,
    });
    itineraryCalls = result.fromCache ? 0 : 1;
    textMeta = {
      modelUsed: result.modelUsed,
      fromCache: result.fromCache,
      degraded: result.degraded,
      reason: result.degradedReason,
    };
    if (!result.degraded) {
      itineraryText = result.data;
      const gaps = textGaps(result.data, expected);
      if (gaps.days.length) {
        fallbackReasons.push(`itinerary gaps: ${gaps.days.join(", ")}`);
      }
    }
  }

  const text = itineraryText ? textByPlaceId(itineraryText.days) : new Map();
  const assembled = assembleDays({
    plannedDays,
    targets,
    text,
    dayText: itineraryText?.days,
    dates,
    destinationName: circuitName,
  });

  const base = buildDegradedPlan({
    request,
    destination: { name: circuitName, region: country.name, country: country.name },
    targets,
    plannedDays,
    startDate: request.startDate ?? null,
  });

  const tierById = new Map(
    plannedDays.flatMap((day) =>
      day.places
        .filter((place) => place.tier)
        .map((place) => [place.placeId, place.tier] as const),
    ),
  );

  const days: DayPlan[] = (itineraryText ? assembled : base.days).map((day) => ({
    ...day,
    city: plannedDays.find((item) => item.day === day.day)?.city,
    items: day.items.map((item) =>
      item.placeId && tierById.has(item.placeId)
        ? { ...item, tier: tierById.get(item.placeId) }
        : item,
    ),
  }));

  const content: TripPlanContent = planDayTravel(
    normalizePlanContent({
      ...base,
      destination: {
        ...base.destination,
        name: circuitName,
        region: country.name,
        country: country.name,
        summary:
          itineraryText?.destination.summary ||
          `A ${targets.days}-day circuit through ${order.map((city) => city.name).join(", ")}.`,
        whyChosen:
          itineraryText?.destination.whyChosen ||
          suggestionNotes ||
          "A multi-city route built around your interests.",
      },
      days,
      transport: {
        ...base.transport,
        ...(intercity.legs[0]
          ? {
              toDestination: {
                mode:
                  intercity.legs[0].options[0]?.mode === "coach"
                    ? "Bus"
                    : intercity.legs[0].options[0]?.mode === "flight"
                      ? "Flight"
                      : "Train",
                duration: `${intercity.legs[0].options[0]?.durationMinutes ?? 0} min`,
                cost: {
                  amount: intercity.legs[0].options[0]?.fare?.minInr ?? 0,
                  currency: "INR",
                  kind:
                    intercity.legs[0].options[0]?.fareStatus === "found"
                      ? "verified"
                      : "estimate",
                },
                notes: "Intercity estimate. Confirm with the operator before booking.",
              },
            }
          : {}),
      },
      placePool: publicPool(
        plannedDays.flatMap((day) => day.places).slice(-12),
      ),
      placeSources: {
        google_places: plannedDays
          .flatMap((day) => day.places)
          .filter((place) => place.source === "google_places").length,
        ai: 0,
      },
      placesRequestsUsed: placesRequests,
      placesFallback: fallback,
      circuit,
      intercityLegs: intercity.legs,
      assumptions: [
        ...base.assumptions,
        suggestionNotes,
        "Transfer days have a lighter sightseeing plan because part of the day is travel.",
        "Intercity fares and durations are planning estimates unless marked otherwise.",
        "Home flights show NA when no live fare was loaded; use the search links.",
      ].filter(Boolean),
    }),
    plannedDays,
  );

  const home = homeAirportFromText(request.from);
  const arrivalCity = order.find((city) => city.name === arrivalName) ?? order[0];
  const departureCity =
    order.find((city) => city.name === departureName) ?? order[order.length - 1];
  const arrivalAirport = airportByIata(arrivalCity?.airport);
  const departureAirport = airportByIata(departureCity?.airport);
  const homeName = home?.municipality || request.from || "Home";
  const homeFlights = {
    outbound: flightLeg({
      fromName: homeName,
      toName: arrivalCity?.name ?? "",
      fromIata: home?.iata ?? null,
      toIata: arrivalAirport?.iata ?? null,
      date: request.startDate,
    }),
    inbound: flightLeg({
      fromName: departureCity?.name ?? "",
      toName: homeName,
      fromIata: departureAirport?.iata ?? null,
      toIata: home?.iata ?? null,
      date: request.endDate,
    }),
    note:
      circuit.openJaw
        ? "Different arrival and departure city: book two one-way flights."
        : "Round-trip flights from your starting city.",
  };

  const foreign = country.iso2 !== homeCountry();
  const entry = await visaNoteFor({
    countryName: country.name,
    nationality: request.documents?.nationality,
    foreign,
  });
  const documents = {
    checklist: [
      ...(foreign ? [passportReminder()] : []),
      ...(entry.note
        ? [
            {
              item: `Entry requirements for ${country.name}`,
              required: true,
              note: entry.note,
            },
          ]
        : []),
    ],
    visaNotes: entry.note || content.documents.visaNotes,
  };
  const sources = entry.source ? [...content.sources, entry.source] : content.sources;

  const chosenOptions = intercity.legs.map(
    (leg) => leg.options.find((option) => option.mode === leg.chosenMode) ?? leg.options[0],
  );
  const strictBudget = request.budgetStyle === "Budget-friendly";
  const intercityPerPerson = chosenOptions.reduce((sum, option) => {
    if (!option?.fare) return sum;
    return sum + (strictBudget ? option.fare.maxInr : (option.fare.minInr + option.fare.maxInr) / 2);
  }, 0);
  const intercityType = chosenOptions.some((option) => option?.fare) ? "estimate" : "na";
  const flightPerPerson =
    (homeFlights.outbound.fareInr ?? 0) + (homeFlights.inbound.fareInr ?? 0);
  const flightType = flightPerPerson > 0 ? "found" : "na";

  const budgetComputation = computeBudget({
    request,
    targets,
    extras: [
      {
        label: "Intercity travel",
        amountPerPerson: intercityPerPerson,
        type: intercityType,
        note: strictBudget
          ? "Upper end of the estimated ranges for the chosen options."
          : "Midpoint of the estimated ranges for the chosen options.",
      },
      {
        label: "Home flights",
        amountPerPerson: flightPerPerson,
        type: flightType,
        note:
          flightType === "na"
            ? "No live fare was loaded. Use the flight search links before booking."
            : "A fare returned by the flight search.",
      },
    ],
  });
  const plan: TripPlan = tripPlanSchema.parse({
    ...content,
    budget: computationToBudget(
      budgetComputation,
      request.budgetStyle ?? "Balanced",
      Math.max(1, request.people ?? 1),
    ),
    homeFlights,
    documents,
    sources,
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    degraded: !itineraryText,
    assumptions: content.assumptions,
  });

  const meta: PlanMeta = {
    degraded: !itineraryText,
    llmReason: itineraryText ? null : textMeta.reason ?? "text_unavailable",
    model: textMeta.modelUsed,
    cached: textMeta.fromCache,
    calls: {
      gemini: circuitCalls + itineraryCalls,
      tavily: entry.tavilyCalls,
      places: placesRequests,
      transitous: intercity.requests.transitous,
      osrm: osrmCalls,
    },
    cache: { itinerary: textMeta.fromCache, enrichment: false },
    sections: {
      stay: { status: "failed", source: "fallback" },
      transport: { status: "failed", source: "fallback" },
      food: { status: "failed", source: "fallback" },
    },
    timings,
    timeToFirstSectionMs: null,
    fallbackReasons,
  };

  console.info(
    `[circuit] cities=${order.length} legs=${intercity.legs.length} gemini=${meta.calls.gemini} circuitCalls=${circuitCalls} tavily=0 places=${placesRequests} transitous=${intercity.requests.transitous} osrm=${osrmCalls} degraded=${meta.degraded ? "yes" : "no"}`,
  );

  emit({ type: "itinerary", days: plan.days });
  emit({ type: "budget", budget: budgetComputation });
  emit({ type: "done", plan, meta });
  return { plan, meta };
}
