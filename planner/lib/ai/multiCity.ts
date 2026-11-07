import { money } from "@/lib/budget";
import { addDays, inferEndDate, inferStartDate, inferTripDays } from "@/lib/dates";
import { generateStructured } from "@/lib/ai/gemini";
import { mergeSources } from "@/lib/ai/sources";
import { researchForCityDays } from "@/lib/ai/research";
import { fetchExchangeRates } from "@/lib/providers/exchangeRate";
import { fetchWeatherForPlace, geocodePlace } from "@/lib/providers/openMeteo";
import { normalizePlanContent } from "@/lib/planNormalize";
import type { PlanLeg, PlanStop, TripPlanContent } from "@/lib/schemas/plan";
import type { DailyWeather, WeatherResult } from "@/lib/schemas/weather";
import type { CityDays, PlanSkeleton } from "@/lib/schemas/multiCity";
import {
  cityDaysSchema,
  multiCityMetaSchema,
  planSkeletonSchema,
} from "@/lib/schemas/multiCity";
import {
  MULTI_CITY_CITY_DAYS_PROMPT,
  MULTI_CITY_META_PROMPT,
  MULTI_CITY_SKELETON_PROMPT,
} from "@/lib/ai/prompts/multiCity";
import type { ResearchResult } from "@/lib/search/tavily";
import type { DestinationChoice, TripRequest } from "@/lib/schemas/tripRequest";

type StopWithDays = {
  stop: PlanStop;
  days: string[];
  weather: WeatherResult;
  research: ResearchResult | null;
};

function totalDaysFor(request: TripRequest): number {
  return inferTripDays(request);
}

function datesForStop(startDate: string | null, offset: number, days: number): string[] {
  if (!startDate) return Array.from({ length: days }, () => "");
  return Array.from({ length: days }, (_, index) => addDays(startDate, offset + index));
}

function preferredMode(request: TripRequest): string {
  const mode = request.travelModes?.find((item) => item !== "No preference");
  return mode ?? "Train";
}

function buildLeg(
  from: string,
  to: string,
  date: string | null,
  request: TripRequest,
): PlanLeg {
  return {
    from,
    to,
    mode: preferredMode(request),
    duration: "Check live options",
    cost: money(0, "estimate"),
    date,
    source: null,
  };
}

/** A no-AI skeleton for people who asked to keep their exact stop order. */
function buildOrderedSkeleton(request: TripRequest): PlanSkeleton {
  const stops = request.stops ?? [];
  const totalDays = totalDaysFor(request);
  const start = inferStartDate(request);
  const base = Math.max(1, Math.floor(totalDays / Math.max(1, stops.length)));
  let used = 0;
  const plannedStops: PlanStop[] = stops.map((stop, index) => {
    const nights =
      stop.nights ??
      (index === stops.length - 1 ? Math.max(1, totalDays - used) : base);
    const daysHere = Math.max(1, nights);
    const startDate = start ? addDays(start, used) : null;
    const endDate = startDate ? addDays(startDate, daysHere - 1) : null;
    used += daysHere;
    return {
      city: stop.city,
      country: stop.country ?? null,
      nights,
      startDate,
      endDate,
      lat: null,
      lng: null,
    };
  });

  const legs: PlanLeg[] = [];
  let cursor = request.from?.trim() || "Start";
  plannedStops.forEach((stop, index) => {
    legs.push(buildLeg(cursor, stop.city, stop.startDate, request));
    cursor = stop.city;
    if (index === plannedStops.length - 1 && request.travelType === "Round Trip") {
      legs.push(buildLeg(cursor, request.from?.trim() || "Start", stop.endDate, request));
    }
  });

  return {
    stops: plannedStops,
    legs,
    assumptions: [
      "You asked WanderWise to keep your stop order, so the route follows the order you entered.",
      "Intercity fares are rough planning estimates; the live transport section checks them later.",
    ],
  };
}

function splitNights(stops: PlanStop[], totalDays: number): number[] {
  let nights = stops.map((stop) => Math.max(0, Math.min(totalDays, stop.nights ?? 0)));
  let sum = nights.reduce((value, item) => value + item, 0);

  if (sum === 0) {
    const base = Math.max(1, Math.floor(totalDays / stops.length));
    nights = stops.map((_, index) =>
      index === stops.length - 1 ? Math.max(1, totalDays - base * (stops.length - 1)) : base,
    );
    sum = nights.reduce((value, item) => value + item, 0);
  }

  if (sum > totalDays) {
    const scale = totalDays / sum;
    nights = nights.map((value) => Math.max(1, Math.floor(value * scale)));
    let remaining = totalDays - nights.reduce((value, item) => value + item, 0);
    let index = 0;
    while (remaining > 0 && nights.length) {
      nights[index % nights.length] += 1;
      remaining -= 1;
      index += 1;
    }
  }

  // The itinerary can have arrival/departure days that are not full nights.
  // Add any spare days to the last stop so facts.days stays consistent.
  let days = nights.reduce((value, item) => value + item, 0);
  let index = nights.length - 1;
  while (days < totalDays) {
    nights[index] += 1;
    days += 1;
    index = index === 0 ? nights.length - 1 : index - 1;
  }

  return nights;
}

function normalizeSkeleton(
  request: TripRequest,
  skeleton: PlanSkeleton,
): { skeleton: PlanSkeleton; stopDays: string[][] } {
  const totalDays = totalDaysFor(request);
  const rawStops = skeleton.stops.slice(0, 6);
  if (rawStops.length < 2) {
    throw new Error("The route skeleton returned fewer than two stops.");
  }

  const nights = splitNights(rawStops, totalDays);
  const start = inferStartDate(request);
  let offset = 0;
  const stopDays: string[][] = [];
  const stops: PlanStop[] = rawStops.map((stop, index) => {
    const daysHere = Math.max(1, nights[index]);
    const dates = datesForStop(start, offset, daysHere);
    offset += daysHere;
    stopDays.push(dates);
    return {
      ...stop,
      nights: nights[index],
      startDate: dates[0] || null,
      endDate: dates[dates.length - 1] || null,
    };
  });

  const legs = skeleton.legs.length
    ? skeleton.legs
    : stops.flatMap((stop, index) => {
        const previous = index === 0 ? request.from?.trim() || "Start" : stops[index - 1].city;
        const result: PlanLeg[] = [buildLeg(previous, stop.city, stop.startDate, request)];
        if (index === stops.length - 1 && request.travelType === "Round Trip") {
          result.push(buildLeg(stop.city, request.from?.trim() || "Start", stop.endDate, request));
        }
        return result;
      });

  return {
    skeleton: { ...skeleton, stops, legs },
    stopDays,
  };
}

function mergeResearch(results: Array<ResearchResult | null>): ResearchResult | null {
  const valid = results.filter((result): result is ResearchResult => Boolean(result));
  if (!valid.length) return null;
  const seen = new Set<string>();
  const rows = valid.flatMap((result) => result.results);
  const uniqueRows = rows.filter((row) => {
    if (!row.url || seen.has(row.url)) return false;
    seen.add(row.url);
    return true;
  });
  return {
    queries: valid.flatMap((result) => result.queries),
    results: uniqueRows,
    sources: mergeSources(...valid.map((result) => result.sources)),
    searchedAt: new Date().toISOString(),
  };
}

function weatherForPrompt(weather: WeatherResult): string {
  if (!weather.days.length) {
    return weather.note ?? "Live weather is unavailable; use conservative daylight planning.";
  }
  return weather.days
    .slice(0, 7)
    .map(
      (day: DailyWeather) =>
        `${day.date}: ${day.summary}, ${day.lowC ?? "NA"}-${day.highC ?? "NA"}°C, rain ${day.rainChance ?? "NA"}%, sunrise ${day.sunrise ?? "NA"}, sunset ${day.sunset ?? "NA"}`,
    )
    .join("; ");
}

function fallbackDay(
  city: string,
  date: string,
  globalDay: number,
  index: number,
): CityDays["days"][number] {
  return {
    day: globalDay,
    date: date || null,
    city,
    title: `A flexible day in ${city}`,
    summary: "A light day with time to explore at your own pace and a proper meal break.",
    items: [
      {
        id: `city-${index}-rest`,
        startTime: "10:00",
        endTime: "12:00",
        place: `Walk around central ${city}`,
        city,
        type: "attraction",
        lat: null,
        lng: null,
        travelTimeToNext: "15 min to lunch",
        transportMode: "Walking",
        cost: money(0, "estimate"),
        tip: "Check local opening hours before you leave.",
        alternatives: [],
      },
      {
        id: `city-${index}-dinner`,
        startTime: "19:30",
        endTime: "21:00",
        place: `Dinner in ${city}`,
        city,
        type: "food",
        lat: null,
        lng: null,
        travelTimeToNext: null,
        transportMode: null,
        cost: money(0, "estimate"),
        tip: "Ask about ingredients and allergens.",
        alternatives: [],
      },
    ],
  };
}

export async function generateMultiCityPlan(
  request: TripRequest,
  destination?: DestinationChoice,
): Promise<TripPlanContent> {
  const totalDays = totalDaysFor(request);
  const startDate = inferStartDate(request);
  const endDate = inferEndDate(request);

  let skeleton: PlanSkeleton;
  if (request.autoOrderStops === false) {
    skeleton = buildOrderedSkeleton(request);
  } else {
    const ai = await generateStructured({
      schema: planSkeletonSchema,
      systemPrompt: MULTI_CITY_SKELETON_PROMPT,
      payload: {
        request,
        destination: destination ?? null,
        totalDays,
      },
      maxOutputTokens: 2200,
    });
    skeleton = ai.data;
  }

  const normalized = normalizeSkeleton(request, skeleton);
  const routeStops = normalized.skeleton.stops;
  const stopDays = normalized.stopDays;

  // Coordinates make the Leaflet route work even if Gemini omits them.
  await Promise.all(
    routeStops.map(async (stop) => {
      if (stop.lat !== null && stop.lng !== null) return;
      const place = await geocodePlace(stop.city);
      if (place) {
        stop.lat = place.latitude;
        stop.lng = place.longitude;
      }
    }),
  );

  // One focused Tavily search bundle per city, capped at two queries each.
  const contexts = await Promise.all(
    routeStops.map(async (stop, index): Promise<StopWithDays> => {
      const [research, weather] = await Promise.all([
        researchForCityDays(request, stop.city, stop.country),
        fetchWeatherForPlace({
          name: stop.city,
          startDate: stop.startDate ?? startDate,
          endDate: stop.endDate ?? endDate,
        }),
      ]);
      return {
        stop,
        days: stopDays[index],
        weather,
        research,
      };
    }),
  );

  const metaResearch = mergeResearch(contexts.map((context) => context.research));
  const countries = Array.from(
    new Set(routeStops.map((stop) => stop.country).filter((country): country is string => Boolean(country))),
  );
  const exchangeRates = await fetchExchangeRates(countries);
  const metaPromise = generateStructured({
    schema: multiCityMetaSchema,
    systemPrompt: MULTI_CITY_META_PROMPT,
    payload: {
      request,
      destination: destination ?? null,
      skeleton: normalized.skeleton,
      totalDays,
      exchangeRates,
      weatherByCity: contexts.map((context) => ({
        city: context.stop.city,
        note: context.weather.note,
        days: context.weather.days,
      })),
    },
    research: metaResearch,
    maxOutputTokens: 7000,
  });

  const cityPromises = contexts.map((context) =>
    generateStructured({
      schema: cityDaysSchema,
      systemPrompt: MULTI_CITY_CITY_DAYS_PROMPT,
      payload: {
        request,
        stop: context.stop,
        daysForCity: context.days.length,
        dates: context.days,
        weather: context.weather.days,
        weatherNote: context.weather.note,
        weatherSummary: weatherForPrompt(context.weather),
      },
      research: context.research,
      maxOutputTokens: Math.min(7000, Math.max(2500, context.days.length * 1300)),
    }),
  );

  const [meta, ...cityResults] = await Promise.all([metaPromise, ...cityPromises]);

  let globalDay = 1;
  const mergedDays: CityDays["days"] = [];
  cityResults.forEach((result, cityIndex) => {
    const context = contexts[cityIndex];
    const expected = context.days.length;
    const days = [...result.data.days].sort((a, b) => a.day - b.day);
    for (let index = 0; index < expected; index += 1) {
      const original = days[index];
      const day = original
        ? {
            ...original,
            day: globalDay,
            date: context.days[index] || original.date,
            city: context.stop.city,
            items: original.items.map((item, itemIndex) => ({
              ...item,
              id: `${cityIndex}-${globalDay}-${itemIndex}-${item.id}`,
              city: context.stop.city,
            })),
          }
        : fallbackDay(context.stop.city, context.days[index], globalDay, cityIndex);
      mergedDays.push(day);
      globalDay += 1;
    }
  });

  const routeName = routeStops.map((stop) => stop.city).join(" → ");
  const first = routeStops[0];
  const content = normalizePlanContent({
    ...meta.data,
    destination: {
      ...meta.data.destination,
      name: routeName,
      region: routeStops.map((stop) => stop.country || stop.city).join(" · "),
      country: routeStops.length
        ? Array.from(new Set(routeStops.map((stop) => stop.country).filter(Boolean))).join(" · ")
        : meta.data.destination.country,
      lat: first.lat,
      lng: first.lng,
      whyChosen:
        meta.data.destination.whyChosen ||
        `A ${totalDays}-day route through ${routeName}, planned to keep travel time sensible.`,
    },
    facts: {
      ...meta.data.facts,
      startDate: startDate ?? meta.data.facts.startDate,
      endDate: endDate ?? meta.data.facts.endDate,
      days: mergedDays.length,
      travellers: request.people ?? meta.data.facts.travellers,
      tripType: request.travelType ?? meta.data.facts.tripType,
    },
    stops: routeStops,
    legs: normalized.skeleton.legs,
    exchangeRates: exchangeRates
      ? exchangeRates.rates.map((rate) => ({
          ...rate,
          date: exchangeRates.date,
          source: exchangeRates.source,
        }))
      : undefined,
    days: mergedDays,
    sources: metaResearch?.sources ?? [],
    safety: {
      ...meta.data.safety,
      sources: metaResearch?.sources ?? [],
    },
    map: {
      ...meta.data.map,
      center:
        first.lat !== null && first.lng !== null
          ? { lat: first.lat, lng: first.lng }
          : meta.data.map.center,
      pins: routeStops
        .filter((stop) => stop.lat !== null && stop.lng !== null)
        .map((stop) => ({
          name: stop.city,
          lat: stop.lat as number,
          lng: stop.lng as number,
          day: null,
        })),
    },
  });

  return content;
}
