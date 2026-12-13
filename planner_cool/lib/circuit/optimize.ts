import {
  AIRPORTS,
  distanceKm,
  isInternationalCapable,
  nearestAirport,
  type Airport,
  type LatLng,
} from "@/lib/geo/airports";
import type { RegionCode } from "@/lib/geo/countries";
import { durationMinutesFor, eligibleModes } from "@/lib/transport/estimator";
import type { IntercityLegInput } from "@/lib/transport/types";
import type { CircuitCity, CircuitOptimization } from "@/lib/circuit/types";

export type OptimizeOptions = {
  allowOpenJaw: boolean;
  bestOrder: boolean;
  maxAirportKm: number;
  openJawPenaltyMinutes: number;
  region: RegionCode;
  countryIso2: string;
  date?: string;
  durationOverrides?: Map<string, number>;
};

export function airportForCity(city: CircuitCity, maxKm: number): Airport | null {
  let best: { airport: Airport; km: number } | null = null;
  for (const airport of AIRPORTS) {
    if (!isInternationalCapable(airport)) continue;
    const km = distanceKm(city, airport);
    if (km > maxKm) continue;
    if (!best || km < best.km) best = { airport, km };
  }
  return best?.airport ?? null;
}

export function ensureAirportHub(cities: CircuitCity[], maxKm: number): CircuitCity[] {
  if (cities.some((city) => airportForCity(city, maxKm))) return cities;
  const first = cities[0];
  if (!first) return cities;

  const hub = nearestAirport(first.lat, first.lng, {
    types: ["large_airport", "medium_airport"],
    maxKm: Math.max(maxKm, 500),
  });
  if (!hub || !isInternationalCapable(hub)) return cities;

  const next = cities.map((city) => ({ ...city }));
  const longest = next.reduce((best, city, index) => {
    if (city.nights > next[best].nights) return index;
    return best;
  }, 0);
  if (next[longest].nights > 1) next[longest].nights -= 1;

  next.unshift({
    name: hub.municipality || hub.name,
    nights: 1,
    role: "hub",
    whyThisMix: `Added ${hub.municipality || hub.name} so the route can start at an international airport.`,
    famousAnchors: [],
    gemThemes: ["Airport-area neighbourhoods", "Local transport hubs"],
    countryIso2: first.countryIso2,
    lat: hub.lat,
    lng: hub.lng,
    airport: hub.iata,
  });
  return next;
}

export function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  const result: T[][] = [];
  items.forEach((item, index) => {
    const rest = [...items.slice(0, index), ...items.slice(index + 1)];
    for (const tail of permutations(rest)) result.push([item, ...tail]);
  });
  return result;
}

function minutesBetween(a: LatLng, b: LatLng, region: RegionCode): number {
  const km = distanceKm(a, b);
  return Math.min(
    ...eligibleModes(km).map((mode) => durationMinutesFor(mode, km, region)),
  );
}

function overrideMinutes(
  from: CircuitCity,
  to: CircuitCity,
  options: OptimizeOptions,
): number {
  const key = `${from.name}>${to.name}`;
  return (
    options.durationOverrides?.get(key) ??
    minutesBetween(from, to, options.region)
  );
}

function routeMinutes(order: CircuitCity[], options: OptimizeOptions): number {
  let total = 0;
  let longLegPenalty = 0;
  for (let index = 0; index + 1 < order.length; index += 1) {
    const minutes = overrideMinutes(order[index], order[index + 1], options);
    total += minutes;
    if (minutes > 360) longLegPenalty += 45;
  }
  return total + longLegPenalty;
}

function withAirports(cities: CircuitCity[], maxKm: number): CircuitCity[] {
  return cities.map((city) => ({
    ...city,
    airport: city.airport ?? airportForCity(city, maxKm)?.iata ?? null,
  }));
}

function legInput(
  from: CircuitCity,
  to: CircuitCity,
  options: OptimizeOptions,
): IntercityLegInput {
  return {
    from: from.name,
    to: to.name,
    fromCoords: { lat: from.lat, lng: from.lng },
    toCoords: { lat: to.lat, lng: to.lng },
    region: options.region,
    fromCountryIso2: options.countryIso2,
    toCountryIso2: options.countryIso2,
    ...(options.date ? { date: options.date } : {}),
    ...(from.airport ? { fromAirport: from.airport } : {}),
    ...(to.airport ? { toAirport: to.airport } : {}),
  };
}

function buildLegs(
  order: CircuitCity[],
  options: OptimizeOptions,
  returnToStart: boolean,
): IntercityLegInput[] {
  const sequence = returnToStart ? [...order, order[0]] : order;
  const legs: IntercityLegInput[] = [];
  for (let index = 0; index + 1 < sequence.length; index += 1) {
    legs.push(legInput(sequence[index], sequence[index + 1], options));
  }
  return legs;
}

export function optimizeCircuit(
  inputCities: CircuitCity[],
  options: OptimizeOptions,
): CircuitOptimization {
  const cities = withAirports(ensureAirportHub(inputCities, options.maxAirportKm), options.maxAirportKm);
  const airportCities = cities.filter((city) => city.airport);

  if (!options.bestOrder) {
    const arrival = cities.find((city) => city.airport) ?? cities[0];
    const departure = options.allowOpenJaw
      ? [...cities].reverse().find((city) => city.airport) ?? cities[cities.length - 1]
      : arrival;
    const openJaw = Boolean(options.allowOpenJaw && arrival && departure && arrival.name !== departure.name);
    const returnToStart = Boolean(arrival && departure && arrival.name === departure.name);
    return {
      arrival: arrival?.name ?? "",
      departure: departure?.name ?? "",
      order: cities,
      legs: arrival && departure ? buildLegs(cities, options, returnToStart) : [],
      openJaw,
      totalIntercityMinutes:
        arrival && departure ? routeMinutes(cities, options) : 0,
    };
  }

  if (cities.length <= 1 || airportCities.length === 0) {
    return {
      arrival: cities[0]?.name ?? "",
      departure: cities[0]?.name ?? "",
      order: cities,
      legs: [],
      openJaw: false,
      totalIntercityMinutes: 0,
    };
  }

  const canOpenJaw = options.allowOpenJaw && airportCities.length >= 2;
  let best: CircuitOptimization | null = null;

  if (canOpenJaw) {
    for (const order of permutations(cities)) {
      if (!order[0].airport || !order[order.length - 1].airport) continue;
      const openJaw = order[0].name !== order[order.length - 1].name;
      const cost =
        routeMinutes(order, options) + (openJaw ? options.openJawPenaltyMinutes : 0);
      if (!best || cost < best.totalIntercityMinutes) {
        best = {
          arrival: order[0].name,
          departure: order[order.length - 1].name,
          order,
          legs: buildLegs(order, options, false),
          openJaw,
          totalIntercityMinutes: cost,
        };
      }
    }
  }

  if (!best) {
    for (const base of airportCities) {
      const rest = cities.filter((city) => city.name !== base.name);
      for (const order of permutations(rest)) {
        const sequence = [base, ...order];
        const cost = routeMinutes([...sequence, base], options);
        if (!best || cost < best.totalIntercityMinutes) {
          best = {
            arrival: base.name,
            departure: base.name,
            order: sequence,
            legs: buildLegs(sequence, options, true),
            openJaw: false,
            totalIntercityMinutes: cost,
          };
        }
      }
    }
  }

  return (
    best ?? {
      arrival: cities[0].name,
      departure: cities[0].name,
      order: cities,
      legs: [],
      openJaw: false,
      totalIntercityMinutes: 0,
    }
  );
}

export function circuitCitiesForPlan(cities: CircuitCity[]) {
  return cities.map((city) => ({
    name: city.name,
    nights: city.nights,
    role: city.role,
    airport: city.airport ?? null,
    countryIso2: city.countryIso2,
  }));
}
