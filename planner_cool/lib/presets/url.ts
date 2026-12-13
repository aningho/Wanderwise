import { z } from "zod";

import {
  getPackage,
  type PackageStop,
  type PackageStyle,
  type TravelPackage,
} from "@/lib/presets/packages";

export type PresetConfig = {
  days: number;
  travellers: number;
  style: PackageStyle;
  month?: string;
  stops: PackageStop[];
};

const daysSchema = z.number().int().min(1).max(30);
const travellersSchema = z.number().int().min(1).max(30);
const styleSchema = z.enum(["budget", "balanced", "premium"]);
const monthSchema = z.string().trim().min(1).max(20);
const stopSchema = z.object({
  city: z.string().trim().min(1).max(80),
  nights: z.number().int().min(1).max(14),
});
const stopsSchema = z.array(stopSchema).min(1).max(6);

export const presetConfigSchema = z.object({
  days: z.number().int().min(1).max(30),
  travellers: z.number().int().min(1).max(30),
  style: z.enum(["budget", "balanced", "premium"]),
  month: z.string().trim().min(1).max(20).optional(),
  stops: stopsSchema,
});

function numberOrUndefined(value: string | null): number | undefined {
  if (value === null || value.trim() === "") return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

export function defaultConfigForPackage(pkg: TravelPackage): PresetConfig {
  return {
    days: pkg.baseDays,
    travellers: 2,
    style: "balanced",
    stops: pkg.stops.map((stop) => ({ ...stop })),
  };
}

export function encodeStops(stops: PackageStop[]): string {
  return stops.map((stop) => `${stop.city}:${stop.nights}`).join("|");
}

export function decodeStops(value: string | null): PackageStop[] | undefined {
  if (!value) return undefined;
  const parsed = value
    .split("|")
    .map((part) => {
      const index = part.lastIndexOf(":");
      if (index <= 0) return null;
      const city = part.slice(0, index).trim();
      const nights = Number(part.slice(index + 1));
      if (!city || !Number.isFinite(nights)) return null;
      return { city, nights };
    })
    .filter((stop): stop is PackageStop => Boolean(stop));
  const validated = stopsSchema.safeParse(parsed);
  return validated.success ? validated.data : undefined;
}

export function parsePresetSearchParams(search: string): {
  pkg: TravelPackage | null;
  config: PresetConfig | null;
} {
  const params = new URLSearchParams(search);
  const pkg = getPackage(params.get("preset"));
  if (!pkg) return { pkg: null, config: null };

  const fallback = defaultConfigForPackage(pkg);
  const days = daysSchema.safeParse(numberOrUndefined(params.get("days")));
  const travellers = travellersSchema.safeParse(numberOrUndefined(params.get("people")));
  const style = styleSchema.safeParse(params.get("style"));
  const month = monthSchema.safeParse(params.get("month"));
  const stops = decodeStops(params.get("stops"));

  return {
    pkg,
    config: {
      days: days.success ? days.data : fallback.days,
      travellers: travellers.success ? travellers.data : fallback.travellers,
      style: style.success ? style.data : fallback.style,
      ...(month.success ? { month: month.data } : {}),
      stops: stops ?? fallback.stops,
    },
  };
}

export function presetPlannerHref(pkg: TravelPackage, config: PresetConfig): string {
  const params = new URLSearchParams();
  params.set("preset", pkg.id);
  params.set("days", String(config.days));
  params.set("people", String(config.travellers));
  params.set("style", config.style);
  if (config.month) params.set("month", config.month);
  params.set("stops", encodeStops(config.stops));
  return `/planner?${params.toString()}`;
}
