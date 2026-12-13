import airportRows from "@/lib/geo/airports.json";
import { normalizeGeoText } from "@/lib/geo/countries";

export type AirportType = "large_airport" | "medium_airport";

export type Airport = {
  iata: string;
  name: string;
  municipality: string;
  country: string;
  lat: number;
  lng: number;
  type: AirportType;
};

export type LatLng = { lat: number; lng: number };

export const AIRPORTS = airportRows as Airport[];

const BY_IATA = new Map(AIRPORTS.map((airport) => [airport.iata, airport]));
const COUNTRIES_WITH_LARGE = new Set(
  AIRPORTS.filter((airport) => airport.type === "large_airport").map((airport) => airport.country),
);
const EARTH_RADIUS_KM = 6_371.0088;

export function distanceKm(a: LatLng, b: LatLng): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function airportByIata(iata: string | null | undefined): Airport | null {
  if (!iata) return null;
  return BY_IATA.get(iata.trim().toUpperCase()) ?? null;
}

export function isInternationalCapable(airport: Airport): boolean {
  if (airport.type === "large_airport") return true;
  return !COUNTRIES_WITH_LARGE.has(airport.country);
}

export function findAirportsByCity(name: string, countryIso2?: string | null): Airport[] {
  const wanted = normalizeGeoText(name);
  if (!wanted) return [];
  const country = countryIso2?.trim().toUpperCase() || null;

  return AIRPORTS.filter((airport) => {
    if (country && airport.country !== country) return false;
    const municipality = normalizeGeoText(airport.municipality);
    const airportName = normalizeGeoText(airport.name);
    if (!municipality && !airportName) return false;
    return (
      municipality === wanted ||
      municipality.startsWith(wanted) ||
      municipality.includes(wanted) ||
      airportName.startsWith(`${wanted} `) ||
      airportName.includes(` ${wanted} `)
    );
  }).sort((a, b) => {
    if (a.type !== b.type) return a.type === "large_airport" ? -1 : 1;
    return a.iata.localeCompare(b.iata);
  });
}

export function nearestAirport(
  lat: number,
  lng: number,
  options: { types?: AirportType[]; maxKm?: number } = {},
): Airport | null {
  const types = options.types ? new Set(options.types) : null;
  const maxKm = options.maxKm ?? Number.POSITIVE_INFINITY;
  let best: { airport: Airport; km: number } | null = null;

  for (const airport of AIRPORTS) {
    if (types && !types.has(airport.type)) continue;
    const km = distanceKm({ lat, lng }, airport);
    if (km > maxKm) continue;
    if (!best || km < best.km) best = { airport, km };
  }
  return best?.airport ?? null;
}

export function homeAirportFromText(startText: string | null | undefined): Airport | null {
  if (!startText) return null;
  const normalized = normalizeGeoText(startText);
  if (!normalized) return null;

  let best: { airport: Airport; score: number } | null = null;
  for (const airport of AIRPORTS) {
    const municipality = normalizeGeoText(airport.municipality);
    const name = normalizeGeoText(airport.name);
    let score = 0;
    if (municipality && municipality === normalized) score = 4;
    else if (name && name === normalized) score = 3;
    else if (municipality && normalized.startsWith(`${municipality} `)) score = 2;
    else if (municipality && municipality.split(" ").includes(normalized)) score = 2;
    else if (municipality && normalized.includes(municipality)) score = 1;
    if (!score) continue;

    const typeBonus = airport.type === "large_airport" ? 2 : 0;
    const total = score * 10 + typeBonus;
    if (!best || total > best.score) best = { airport, score: total };
  }
  return best?.airport ?? null;
}
