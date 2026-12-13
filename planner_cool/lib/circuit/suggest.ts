import { z } from "zod";

import { callLLM } from "@/lib/llm/gateway";
import type { CallBudget } from "@/lib/llm/budget";
import type { PackageStop, TravelPackage } from "@/lib/presets/packages";
import { PACKAGES } from "@/lib/presets/packages";
import type { CircuitCity, CircuitRole, CircuitSuggestion } from "@/lib/circuit/types";
import type { CountryRecord } from "@/lib/geo/countries";
import { normalizeGeoText } from "@/lib/geo/countries";
import { geocodeCity } from "@/lib/geo/geocode";

const circuitCitySchema = z.object({
  name: z.string().trim().min(1).max(80),
  nights: z.number().int().min(1).max(14),
  role: z.enum(["hub", "culture", "nature", "coast", "village"]),
  whyThisMix: z.string().trim().min(1).max(240),
  famousAnchors: z.array(z.string().trim().min(1).max(120)).min(1).max(2),
  gemThemes: z.array(z.string().trim().min(1).max(120)).length(2),
});

export const circuitModelSchema = z.object({
  cities: z.array(circuitCitySchema).min(2).max(6),
  notes: z.string().trim().max(400),
});

type ModelCircuit = z.infer<typeof circuitModelSchema>;

export const CIRCUIT_PROMPT = `You are WanderWise, designing a multi-city route inside one country.

Pick 2 to 6 real cities, about one stop per 2 to 3 nights. Cover variety instead of only the
three most famous tourist cities. When the trip is 6 days or longer, include at least one smaller
or lesser-known stop. Keep the route geographically sensible with no needless backtracking.

Rules:
- Every city must be a real city inside the requested country.
- Nights must be at least 1 and should add up to the requested number of nights.
- "role" is one of hub, culture, nature, coast or village.
- "whyThisMix" explains in one sentence why these stops work together.
- "famousAnchors" is 1 or 2 well-known sights, using general names only.
- "gemThemes" is exactly 2 types of lesser-known experiences, never business names.
- Never invent a business, restaurant, hotel or tour operator.
- Never state or imply prices, fares, opening hours or visa rules.
- Do not add fields or commentary. Return only the JSON object matching the schema.`;

function clampNights(nights: number[], targetNights: number): number[] {
  if (!nights.length) return [];
  const values = nights.map((value) => Math.max(1, Math.round(value)));
  const limit = Math.min(values.length, Math.max(1, targetNights));
  const trimmed = values.slice(0, limit);
  let sum = trimmed.reduce((total, value) => total + value, 0);
  while (sum < targetNights) {
    trimmed[trimmed.length - 1] += 1;
    sum += 1;
  }
  while (sum > targetNights) {
    const index = trimmed.findIndex((value) => value > 1);
    if (index < 0) break;
    trimmed[index] -= 1;
    sum -= 1;
  }
  return trimmed;
}

function scaleNights(stops: PackageStop[], targetNights: number): number[] {
  if (targetNights <= 0) return [];
  if (targetNights <= stops.length) {
    return stops.slice(0, targetNights).map(() => 1);
  }
  const total = stops.reduce((sum, stop) => sum + stop.nights, 0) || stops.length;
  const raw = stops.map((stop) => (stop.nights / total) * targetNights);
  const values = raw.map((value) => Math.max(1, Math.floor(value)));
  let used = values.reduce((sum, value) => sum + value, 0);
  const remainders = raw
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction);
  let cursor = 0;
  while (used < targetNights) {
    const entry = remainders[cursor % remainders.length];
    values[entry.index] += 1;
    used += 1;
    cursor += 1;
  }
  return values;
}

function roleFor(stopIndex: number, pkg: TravelPackage): CircuitRole {
  if (stopIndex === 0) return "hub";
  if (pkg.tags.includes("beaches")) return "coast";
  if (pkg.tags.includes("mountains") || pkg.tags.includes("nature")) return "nature";
  if (stopIndex === pkg.stops.length - 1 && pkg.tags.includes("culture")) return "village";
  return "culture";
}

async function citiesFromPackage(
  pkg: TravelPackage,
  country: CountryRecord,
  days: number,
): Promise<CircuitCity[]> {
  const targetNights = Math.max(1, days - 1);
  const nights = scaleNights(pkg.stops, targetNights);
  const cities: CircuitCity[] = [];

  for (let index = 0; index < nights.length; index += 1) {
    const stop = pkg.stops[index];
    if (!stop) continue;
    const geocoded = await geocodeCity(stop.city, country.iso2);
    if (!geocoded) continue;
    cities.push({
      name: geocoded.name,
      nights: nights[index],
      role: roleFor(index, pkg),
      whyThisMix: pkg.tagline,
      famousAnchors: pkg.highlights.slice(0, 2),
      gemThemes: [...pkg.gemThemes],
      countryIso2: geocoded.countryIso2 || country.iso2,
      lat: geocoded.lat,
      lng: geocoded.lng,
    });
  }
  return cities;
}

function packageForCountry(countryIso2: string): TravelPackage | null {
  return (
    PACKAGES.find(
      (pkg) => pkg.countryIso2 === countryIso2 && pkg.scope === "international",
    ) ??
    PACKAGES.find((pkg) => pkg.countryIso2 === countryIso2) ??
    null
  );
}

async function normaliseModelCircuit(
  model: ModelCircuit,
  country: CountryRecord,
  days: number,
): Promise<CircuitCity[]> {
  const targetNights = Math.max(1, days - 1);
  const candidates: CircuitCity[] = [];
  const seen = new Set<string>();

  for (const city of model.cities) {
    if (candidates.length >= 6) break;
    const key = normalizeGeoText(city.name);
    if (!key || seen.has(key)) continue;
    const geocoded = await geocodeCity(city.name, country.iso2);
    if (!geocoded) continue;
    if (geocoded.countryIso2 && geocoded.countryIso2 !== country.iso2) continue;
    seen.add(key);
    candidates.push({
      name: geocoded.name,
      nights: city.nights,
      role: city.role,
      whyThisMix: city.whyThisMix,
      famousAnchors: city.famousAnchors,
      gemThemes: city.gemThemes,
      countryIso2: country.iso2,
      lat: geocoded.lat,
      lng: geocoded.lng,
    });
  }

  const maxCities = Math.min(6, Math.max(1, targetNights));
  const limited = candidates.slice(0, maxCities);
  const nights = clampNights(
    limited.map((city) => city.nights),
    targetNights,
  );
  return limited.map((city, index) => ({ ...city, nights: nights[index] }));
}

export async function fallbackCircuit(
  country: CountryRecord,
  days: number,
): Promise<CircuitCity[]> {
  const pkg = packageForCountry(country.iso2);
  if (pkg) {
    const fromPackage = await citiesFromPackage(pkg, country, days);
    if (fromPackage.length >= 2) return fromPackage;
  }

  const targetNights = Math.max(1, days - 1);
  const names = (country.cities ?? []).slice(0, Math.min(3, Math.max(1, targetNights)));
  const cities: CircuitCity[] = [];
  for (const name of names) {
    const geocoded = await geocodeCity(name, country.iso2);
    if (!geocoded) continue;
    cities.push({
      name: geocoded.name,
      nights: 1,
      role: cities.length === 0 ? "hub" : "culture",
      whyThisMix: `A simple first route through ${country.name}.`,
      famousAnchors: ["City centre", "Local market"],
      gemThemes: ["Neighbourhood backstreets", "Small local museums"],
      countryIso2: country.iso2,
      lat: geocoded.lat,
      lng: geocoded.lng,
    });
  }

  const nights = clampNights(cities.map(() => 1), targetNights);
  return cities.map((city, index) => ({ ...city, nights: nights[index] }));
}

export async function suggestCircuit(input: {
  country: CountryRecord;
  days: number;
  month?: string;
  pace: string;
  interests: string[];
  discoveryMode: string;
  budget: CallBudget;
}): Promise<CircuitSuggestion> {
  const pkg = packageForCountry(input.country.iso2);
  if (pkg) {
    const cities = await citiesFromPackage(pkg, input.country, input.days);
    if (cities.length >= 2) {
      return {
        cities,
        notes: `Used the saved ${pkg.name} circuit.`,
        geminiCalls: 0,
        preset: true,
      };
    }
  }

  const result = await callLLM({
    task: "circuit",
    schema: circuitModelSchema,
    systemPrompt: CIRCUIT_PROMPT,
    payload: {
      country: input.country.name,
      countryIso2: input.country.iso2,
      days: input.days,
      nights: Math.max(1, input.days - 1),
      month: input.month ?? null,
      pace: input.pace,
      interests: input.interests.slice().sort(),
      discoveryMode: input.discoveryMode,
    },
    cacheInput: {
      countryIso2: input.country.iso2,
      daysBucket: Math.ceil(input.days / 3),
      month: input.month ?? null,
      pace: input.pace,
      interests: input.interests.slice().sort(),
      discoveryMode: input.discoveryMode,
    },
    cacheKey: `circuit:v1:${input.country.iso2}:${Math.ceil(input.days / 3)}:${input.month ?? "any"}:${input.pace}:${input.discoveryMode}`,
    maxOutputTokens: 2_600,
    tokenEstimate: 1_300,
    budget: input.budget,
  });

  if (!result.degraded) {
    const cities = await normaliseModelCircuit(result.data, input.country, input.days);
    if (cities.length >= 2) {
      return {
        cities,
        notes: result.data.notes,
        geminiCalls: result.fromCache ? 0 : 1,
        preset: false,
      };
    }
  }

  const fallback = await fallbackCircuit(input.country, input.days);
  return {
    cities: fallback,
    notes: "Used a simple circuit because the model did not return a usable route.",
    geminiCalls: result.degraded ? 0 : result.fromCache ? 0 : 1,
    preset: false,
  };
}
