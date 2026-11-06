import "server-only";

import { z } from "zod";

import { cacheKey, getCached, setCached } from "@/lib/ai/cache";
import { addDays, todayISO } from "@/lib/dates";
import type { DailyWeather, WeatherResult } from "@/lib/schemas/weather";

/**
 * Open-Meteo is free and needs no API key. This module is the only place that
 * talks to it, and it never lets a network problem reach a caller: worst case
 * it returns a calm empty result that says why.
 */

const GEOCODE_ENDPOINT = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_ENDPOINT = "https://api.open-meteo.com/v1/forecast";

const REQUEST_TIMEOUT_MS = 15_000;
const RETRY_DELAY_MS = 500;
/** Weather does not change fast enough to justify a shorter cache. */
const WEATHER_TTL_MS = 6 * 60 * 60_000;
/** Open-Meteo publishes at most 16 forecast days, today included. */
const FORECAST_WINDOW_DAYS = 16;
const DEFAULT_FORECAST_DAYS = 7;

const DAILY_FIELDS = [
  "weather_code",
  "temperature_2m_max",
  "temperature_2m_min",
  "precipitation_probability_max",
  "sunrise",
  "sunset",
].join(",");

export const OUT_OF_WINDOW_NOTE =
  "Dates are outside the 16-day forecast window. Typical weather was used from search.";

/** Short WMO weather interpretation code descriptions. */
const WMO_SUMMARIES: Record<number, string> = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Rime fog",
  51: "Light drizzle",
  53: "Drizzle",
  55: "Heavy drizzle",
  56: "Freezing drizzle",
  57: "Heavy freezing drizzle",
  61: "Light rain",
  63: "Rain",
  65: "Heavy rain",
  66: "Freezing rain",
  67: "Heavy freezing rain",
  71: "Light snow",
  73: "Snow",
  75: "Heavy snow",
  77: "Snow grains",
  80: "Light showers",
  81: "Showers",
  82: "Violent showers",
  85: "Light snow showers",
  86: "Heavy snow showers",
  95: "Thunderstorm",
  96: "Thunderstorm with hail",
  99: "Severe thunderstorm with hail",
};

export function describeWeatherCode(code: number | null): string {
  if (code === null || !Number.isFinite(code)) return "No weather summary available";
  return WMO_SUMMARIES[Math.round(code)] ?? "Mixed conditions";
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function round1(value: number | null): number | null {
  return value === null ? null : Math.round(value * 10) / 10;
}

function clampPercent(value: number | null): number | null {
  if (value === null) return null;
  return Math.min(100, Math.max(0, Math.round(value)));
}

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text.length ? text : null;
}

/** Accepts only a real YYYY-MM-DD calendar day; anything else becomes null. */
function isoDate(value: unknown): string | null {
  const text = cleanText(value);
  if (!text) return null;
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(text);
  if (!match) return null;
  const date = new Date(`${match[1]}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10) === match[1] ? match[1] : null;
}

function isValidCoordinate(latitude: number, longitude: number): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180
  );
}

type FetchOutcome = { ok: true; payload: unknown } | { ok: false; status: number | null };

async function requestJson(url: string): Promise<FetchOutcome> {
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!response.ok) return { ok: false, status: response.status };
    return { ok: true, payload: await response.json() };
  } catch {
    return { ok: false, status: null };
  }
}

function isRetryableStatus(status: number | null): boolean {
  return status === 429 || (status !== null && status >= 500 && status < 600);
}

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 15s timeout per attempt and exactly one retry, only for 429/5xx. Client
 * errors (400/404) are final because retrying them cannot help.
 */
async function fetchJson(url: string): Promise<unknown | null> {
  const first = await requestJson(url);
  if (first.ok) return first.payload;
  if (!isRetryableStatus(first.status)) return null;

  await pause(RETRY_DELAY_MS);
  const second = await requestJson(url);
  return second.ok ? second.payload : null;
}

const geocodeResponseSchema = z.object({
  results: z
    .array(
      z.object({
        name: z.string().default(""),
        latitude: z.number(),
        longitude: z.number(),
        admin1: z.string().nullish(),
        country: z.string().nullish(),
        timezone: z.string().nullish(),
      }),
    )
    .default([]),
});

export type GeocodedPlace = {
  name: string;
  admin1: string | null;
  country: string | null;
  latitude: number;
  longitude: number;
  timezone: string | null;
};

/** Resolves a place name to its best-match coordinates. Null when nothing matched. */
export async function geocodePlace(name: string): Promise<GeocodedPlace | null> {
  const query = name.trim();
  if (!query) return null;

  const url = new URL(GEOCODE_ENDPOINT);
  url.searchParams.set("name", query);
  url.searchParams.set("count", "1");
  url.searchParams.set("language", "en");
  url.searchParams.set("format", "json");

  const payload = await fetchJson(url.toString());
  if (payload === null) return null;

  const parsed = geocodeResponseSchema.safeParse(payload);
  if (!parsed.success) return null;

  const match = parsed.data.results[0];
  if (!match || !isValidCoordinate(match.latitude, match.longitude)) return null;

  return {
    name: match.name.trim() || query,
    admin1: match.admin1 ?? null,
    country: match.country ?? null,
    latitude: match.latitude,
    longitude: match.longitude,
    timezone: match.timezone ?? null,
  };
}

const nullableNumberArray = z.array(z.number().nullish()).default([]);
const nullableStringArray = z.array(z.string().nullish()).default([]);

/** Loose on purpose: unknown keys are dropped and missing arrays become empty. */
const forecastResponseSchema = z.object({
  timezone: z.string().nullish(),
  daily: z
    .object({
      time: nullableStringArray,
      weather_code: nullableNumberArray,
      temperature_2m_max: nullableNumberArray,
      temperature_2m_min: nullableNumberArray,
      precipitation_probability_max: nullableNumberArray,
      sunrise: nullableStringArray,
      sunset: nullableStringArray,
    })
    .nullish(),
});

export type ForecastQuery = {
  latitude: number;
  longitude: number;
  /** Both dates are needed to use start_date/end_date, otherwise forecast_days is used. */
  startDate?: string | null;
  endDate?: string | null;
  /** Only used with forecast_days; clamped to 1-16. */
  days?: number;
};

/**
 * Raw daily forecast for a coordinate pair. Throws only on transport/validation
 * failures; `fetchWeatherForPlace` is the calm entry point for callers.
 */
export async function forecast(query: ForecastQuery): Promise<DailyWeather[]> {
  if (!isValidCoordinate(query.latitude, query.longitude)) {
    throw new Error("Open-Meteo needs valid latitude and longitude coordinates.");
  }

  const url = new URL(FORECAST_ENDPOINT);
  url.searchParams.set("latitude", query.latitude.toFixed(4));
  url.searchParams.set("longitude", query.longitude.toFixed(4));
  url.searchParams.set("daily", DAILY_FIELDS);
  url.searchParams.set("timezone", "auto");

  const startDate = isoDate(query.startDate);
  const endDate = isoDate(query.endDate);
  if (startDate && endDate) {
    url.searchParams.set("start_date", startDate);
    url.searchParams.set("end_date", endDate);
  } else {
    const days = Math.min(
      Math.max(Math.round(query.days ?? DEFAULT_FORECAST_DAYS), 1),
      FORECAST_WINDOW_DAYS,
    );
    url.searchParams.set("forecast_days", String(days));
  }

  const payload = await fetchJson(url.toString());
  if (payload === null) throw new Error("Open-Meteo forecast is unavailable.");

  const parsed = forecastResponseSchema.safeParse(payload);
  if (!parsed.success) throw new Error("Open-Meteo returned an unexpected forecast response.");

  const daily = parsed.data.daily;
  if (!daily) return [];

  const checkedAt = new Date().toISOString();
  const days: DailyWeather[] = [];

  for (let index = 0; index < daily.time.length; index += 1) {
    const date = isoDate(daily.time[index]);
    if (!date) continue;

    const code = finiteNumber(daily.weather_code[index]);
    days.push({
      date,
      weatherCode: code === null ? null : Math.round(code),
      summary: describeWeatherCode(code),
      highC: round1(finiteNumber(daily.temperature_2m_max[index])),
      lowC: round1(finiteNumber(daily.temperature_2m_min[index])),
      rainChance: clampPercent(finiteNumber(daily.precipitation_probability_max[index])),
      sunrise: cleanText(daily.sunrise[index]),
      sunset: cleanText(daily.sunset[index]),
      typical: false,
      source: "Open-Meteo",
      checkedAt,
    });
  }

  return days;
}

export function emptyWeatherResult(
  location: string,
  note: string | null,
  overrides: Partial<Pick<WeatherResult, "lat" | "lng" | "source" | "typical">> = {},
): WeatherResult {
  return {
    days: [],
    location,
    lat: overrides.lat ?? null,
    lng: overrides.lng ?? null,
    source: overrides.source ?? "Open-Meteo",
    checkedAt: new Date().toISOString(),
    note,
    typical: overrides.typical ?? false,
  };
}

type ForecastWindow = {
  startDate: string;
  endDate: string;
  /** Set when the requested trip is only partly covered by the live forecast. */
  note: string | null;
};

/**
 * Open-Meteo only knows about today → today + 15 days. A trip that falls
 * entirely outside that window returns null so the caller can fall back to
 * typical weather from search instead of inventing numbers. A trip that only
 * partly overlaps is clipped to the live days and says so in `note`.
 */
function resolveForecastWindow(
  startDate?: string | null,
  endDate?: string | null,
  today = todayISO(),
): ForecastWindow | null {
  const start = isoDate(startDate);
  const end = isoDate(endDate);
  if (!start || !end || end < start) return null;

  const windowStart = today;
  const windowEnd = addDays(today, FORECAST_WINDOW_DAYS - 1);
  if (end < windowStart) return null;
  if (start > windowEnd) return null;

  const clippedStart = start < windowStart ? windowStart : start;
  const clippedEnd = end > windowEnd ? windowEnd : end;
  const clipped = clippedStart !== start || clippedEnd !== end;

  return {
    startDate: clippedStart,
    endDate: clippedEnd,
    note: clipped
      ? `Live weather covers ${clippedStart} to ${clippedEnd}: Open-Meteo forecasts ${FORECAST_WINDOW_DAYS} days ahead at most.`
      : null,
  };
}

export type WeatherPlaceQuery = {
  name: string;
  startDate?: string | null;
  endDate?: string | null;
  /** Optional coordinates (from a saved plan) to skip geocoding. */
  latitude?: number | null;
  longitude?: number | null;
};

/**
 * Live daily weather for a place and a date range, cached for six hours.
 *
 * Guarantees:
 * - never throws; every failure becomes an empty result with a note;
 * - no temperature, rain chance or summary is ever invented;
 * - missing dates, or dates outside the 16-day window, return an empty result
 *   whose note points the caller at typical weather from search.
 */
export async function fetchWeatherForPlace(query: WeatherPlaceQuery): Promise<WeatherResult> {
  const location = (query.name ?? "").trim() || "Unknown place";
  const today = todayISO();

  const rawLat = finiteNumber(query.latitude);
  const rawLng = finiteNumber(query.longitude);
  const coordinates =
    rawLat !== null && rawLng !== null && isValidCoordinate(rawLat, rawLng)
      ? { latitude: rawLat, longitude: rawLng }
      : null;

  const window = resolveForecastWindow(query.startDate, query.endDate, today);
  const key = cacheKey({
    provider: "open-meteo",
    location: location.toLowerCase(),
    today,
    startDate: window?.startDate ?? isoDate(query.startDate),
    endDate: window?.endDate ?? isoDate(query.endDate),
    latitude: coordinates?.latitude ?? null,
    longitude: coordinates?.longitude ?? null,
  });

  const cached = getCached<WeatherResult>(key);
  if (cached) return cached;

  // Dates absent or beyond the forecast horizon: give an honest empty result
  // (typical: true says "use seasonal weather from search", not "it is sunny").
  if (!window) {
    const result = emptyWeatherResult(location, OUT_OF_WINDOW_NOTE, {
      lat: coordinates?.latitude ?? null,
      lng: coordinates?.longitude ?? null,
      source: "search",
      typical: true,
    });
    setCached(key, result, WEATHER_TTL_MS);
    return result;
  }

  try {
    let resolved = coordinates;
    if (!resolved) {
      const place = await geocodePlace(location);
      if (!place) {
        return emptyWeatherResult(
          location,
          `We could not place "${location}" on the map, so live weather is unavailable.`,
          { source: "search", typical: true },
        );
      }
      resolved = { latitude: place.latitude, longitude: place.longitude };
    }

    const { latitude, longitude } = resolved;

    const days = await forecast({
      latitude,
      longitude,
      startDate: window.startDate,
      endDate: window.endDate,
    });

    if (!days.length) {
      return emptyWeatherResult(location, "Open-Meteo has no forecast for these dates yet.", {
        lat: latitude,
        lng: longitude,
        source: "search",
        typical: true,
      });
    }

    const result: WeatherResult = {
      days,
      location,
      lat: latitude,
      lng: longitude,
      source: "Open-Meteo",
      checkedAt: new Date().toISOString(),
      note: window.note,
      typical: false,
    };

    setCached(key, result, WEATHER_TTL_MS);
    return result;
  } catch (error) {
    console.warn("[WanderWise weather] Open-Meteo lookup failed", error);
    return emptyWeatherResult(
      location,
      "Live weather is unavailable right now. Please check the forecast closer to your trip.",
      {
        lat: coordinates?.latitude ?? null,
        lng: coordinates?.longitude ?? null,
      },
    );
  }
}
