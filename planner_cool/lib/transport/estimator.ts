import { distanceKm } from "@/lib/geo/airports";
import type { RegionCode } from "@/lib/geo/countries";
import { getRateToInr } from "@/lib/currency/rates";
import { FARE_RATES_USD_PER_KM, MIN_FARE_USD } from "@/lib/transport/fare-rates";
import { googleFlightsUrl, googleMapsUrl, rome2rioUrl } from "@/lib/transport/links";
import { operatorLinks } from "@/lib/transport/operators";
import type {
  IntercityLegInput,
  TransportFare,
  TransportMode,
  TransportOption,
} from "@/lib/transport/types";

const DETOUR_FACTOR: Record<TransportMode, number> = {
  train: 1.25,
  coach: 1.3,
  drive: 1.3,
  ferry: 1.25,
  flight: 1.1,
};

const RAIL_SPEED_KMH: Record<RegionCode, number> = {
  WE: 140,
  EE: 90,
  EA: 150,
  SEA: 65,
  ME: 80,
  NA: 110,
  OC: 100,
  LA: 70,
  SA: 70,
  AF: 70,
};

const COACH_SPEED_KMH: Record<RegionCode, number> = {
  WE: 65,
  EE: 60,
  EA: 60,
  SEA: 50,
  ME: 55,
  NA: 65,
  OC: 65,
  LA: 55,
  SA: 50,
  AF: 55,
};

const OVERHEAD_MINUTES: Record<TransportMode, number> = {
  train: 20,
  coach: 15,
  drive: 0,
  ferry: 30,
  flight: 90,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function railSpeedFor(distance: number, region: RegionCode): number {
  let speed = RAIL_SPEED_KMH[region];
  if (distance < 200) speed *= 0.8;
  if (distance > 800) speed *= 1.1;
  return clamp(speed, 60, 160);
}

export function coachSpeedFor(region: RegionCode): number {
  return clamp(COACH_SPEED_KMH[region], 50, 70);
}

export function durationMinutesFor(
  mode: TransportMode,
  distance: number,
  region: RegionCode,
): number {
  if (mode === "flight") {
    return Math.max(
      60,
      Math.round((distance / 800) * 60 + OVERHEAD_MINUTES.flight),
    );
  }
  const speed =
    mode === "train"
      ? railSpeedFor(distance, region)
      : mode === "coach"
        ? coachSpeedFor(region)
        : mode === "drive"
          ? 70
          : 45;
  const minutes = (distance * DETOUR_FACTOR[mode]) / speed * 60 + OVERHEAD_MINUTES[mode];
  return Math.max(15, Math.round(minutes));
}

export function eligibleModes(distance: number): TransportMode[] {
  if (distance > 1_500) return ["flight"];
  if (distance > 700) return ["train", "coach", "flight"];
  if (distance <= 120) return ["train", "coach", "drive"];
  const modes: TransportMode[] = ["train", "coach", "drive"];
  if (distance > 400) modes.push("flight");
  return modes;
}

function fareFor(
  mode: TransportMode,
  distance: number,
  region: RegionCode,
  usdToInr: number,
): TransportFare | null {
  if (mode === "flight" || usdToInr <= 0) return null;
  const [low, high] = FARE_RATES_USD_PER_KM[mode][region];
  const effectiveKm = distance * DETOUR_FACTOR[mode];
  const localMin = Math.max(MIN_FARE_USD[mode], effectiveKm * low);
  const localMax = Math.max(localMin * 1.12, effectiveKm * high);
  return {
    minInr: Math.round(localMin * usdToInr),
    maxInr: Math.round(localMax * usdToInr),
    localMin: Math.round(localMin * 100) / 100,
    localMax: Math.round(localMax * 100) / 100,
    currency: "USD",
  };
}

function linksFor(input: IntercityLegInput) {
  return {
    googleMaps: googleMapsUrl(input.from, input.to),
    rome2rio: rome2rioUrl(input.from, input.to),
    operators: operatorLinks(input.fromCountryIso2, input.toCountryIso2),
  };
}

export function estimateOptions(
  input: IntercityLegInput,
  usdToInr: number,
  checkedAt = new Date().toISOString(),
): { distanceKm: number; options: TransportOption[] } {
  const km = distanceKm(input.fromCoords, input.toCoords);
  const region = input.region ?? "WE";
  const links = linksFor(input);
  const options = eligibleModes(km).map((mode): TransportOption => {
    const fare = fareFor(mode, km, region, usdToInr);
    return {
      mode,
      durationMinutes: durationMinutesFor(mode, km, region),
      ...(mode === "train" ? { transfers: 0 } : {}),
      fare: fare ?? undefined,
      fareStatus: fare ? "estimate" : "na",
      source: "estimator",
      links: {
        googleMaps: links.googleMaps,
        rome2rio: links.rome2rio,
        ...(mode === "flight"
          ? {
              flights: googleFlightsUrl({
                from: input.from,
                to: input.to,
                fromIata: input.fromAirport,
                toIata: input.toAirport,
                date: input.date,
              }),
            }
          : { operator: links.operators }),
      },
      checkedAt,
    };
  });

  return {
    distanceKm: Math.round(km),
    options: options.sort((a, b) => a.durationMinutes - b.durationMinutes),
  };
}

export async function estimateLeg(
  input: IntercityLegInput,
): Promise<{ distanceKm: number; options: TransportOption[] }> {
  const rate = await getRateToInr("USD");
  return estimateOptions(input, rate?.rate ?? 0);
}
