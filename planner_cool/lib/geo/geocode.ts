import { findAirportsByCity } from "@/lib/geo/airports";

export type GeocodedCity = {
  name: string;
  lat: number;
  lng: number;
  countryIso2: string;
};

export const GEOCODING_ATTRIBUTION =
  "City search by Open-Meteo, location data from GeoNames (CC BY 4.0)";

const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const OPEN_METEO_URL = "https://geocoding-api.open-meteo.com/v1/search";

type CacheEntry = { value: GeocodedCity | null; expiresAt: number };
const cache = new Map<string, CacheEntry>();

export function clearGeocodeCache(): void {
  cache.clear();
}

function cacheKey(name: string, countryIso2?: string | null): string {
  return `${name.trim().toLowerCase()}|${(countryIso2 ?? "").trim().toUpperCase()}`;
}

function fromAirports(name: string, countryIso2?: string | null): GeocodedCity | null {
  const airport = findAirportsByCity(name, countryIso2)[0];
  if (!airport) return null;
  return {
    name: name.trim(),
    lat: airport.lat,
    lng: airport.lng,
    countryIso2: airport.country,
  };
}

async function fetchOpenMeteo(
  name: string,
  countryIso2?: string | null,
): Promise<GeocodedCity | null> {
  const country = countryIso2?.trim().toUpperCase();
  const url = new URL(OPEN_METEO_URL);
  url.searchParams.set("name", name);
  url.searchParams.set("count", "5");
  url.searchParams.set("language", "en");
  url.searchParams.set("format", "json");
  if (country) url.searchParams.set("countryCode", country);

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(5_000),
      });
      if (response.status >= 500 && attempt === 0) continue;
      if (!response.ok) return null;

      const payload = (await response.json()) as {
        results?: Array<{
          name?: string;
          latitude?: number;
          longitude?: number;
          country_code?: string;
        }>;
      };
      const results = payload.results ?? [];
      const match =
        results.find(
          (result) =>
            typeof result.latitude === "number" &&
            typeof result.longitude === "number" &&
            (!country || result.country_code?.toUpperCase() === country),
        ) ?? null;
      if (!match) return null;

      return {
        name: match.name?.trim() || name,
        lat: match.latitude as number,
        lng: match.longitude as number,
        countryIso2: (match.country_code ?? country ?? "").toUpperCase(),
      };
    } catch {
      if (attempt === 0) continue;
      return null;
    }
  }
  return null;
}

export async function geocodeCity(
  name: string,
  countryIso2?: string | null,
): Promise<GeocodedCity | null> {
  const clean = name.trim();
  if (!clean) return null;

  const key = cacheKey(clean, countryIso2);
  const now = Date.now();
  const cached = cache.get(key);
  if (cached && cached.expiresAt > now) return cached.value;

  const value = fromAirports(clean, countryIso2) ?? (await fetchOpenMeteo(clean, countryIso2));
  cache.set(key, { value, expiresAt: now + CACHE_TTL_MS });
  return value;
}
