import type { PackageStyle, TravelPackage } from "@/lib/presets/packages";

export type PricingConfig = {
  styleFactor: Record<PackageStyle, number>;
  groupFactor: (travellers: number) => number;
  roundTo: number;
  minDaysBefore: number;
  maxDaysAfter: number;
  shortenedDayFactor: number;
};

export const PRICING_CONFIG: PricingConfig = {
  styleFactor: {
    budget: 0.8,
    balanced: 1,
    premium: 1.7,
  },
  groupFactor: (travellers) => {
    if (travellers <= 1) return 1.25;
    if (travellers === 2) return 1;
    if (travellers === 3) return 0.97;
    return 0.95;
  },
  roundTo: 500,
  minDaysBefore: 2,
  maxDaysAfter: 7,
  shortenedDayFactor: 0.5,
};

export type PriceInputs = {
  baseDays: number;
  startingBudgetInr: number;
  extraDayInr: number;
  dayDelta: number;
  styleFactor: number;
  groupFactor: number;
  clampedDays: number;
};

export type PricedConfig = {
  perPerson: number;
  total: number;
  label: "Indicative";
  days: number;
  travellers: number;
  style: PackageStyle;
  inputs: PriceInputs;
};

function roundTo(value: number, unit: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value / unit) * unit;
}

export function priceForConfig(
  pkg: TravelPackage,
  config: {
    days: number;
    travellers: number;
    style: PackageStyle;
    stops?: { city: string; nights: number }[];
  },
  pricing = PRICING_CONFIG,
): PricedConfig {
  const minDays = Math.max(1, pkg.baseDays - pricing.minDaysBefore);
  const maxDays = pkg.baseDays + pricing.maxDaysAfter;
  const days = Math.min(maxDays, Math.max(minDays, Math.round(config.days)));
  const travellers = Math.min(30, Math.max(1, Math.round(config.travellers)));
  const dayDelta = days - pkg.baseDays;

  const extra =
    dayDelta >= 0
      ? dayDelta * pkg.extraDayInr
      : dayDelta * pkg.extraDayInr * pricing.shortenedDayFactor;
  const styleFactor = pricing.styleFactor[config.style];
  const groupFactor = pricing.groupFactor(travellers);

  const perPersonRaw = (pkg.startingBudgetInr + extra) * styleFactor * groupFactor;
  const totalRaw = perPersonRaw * travellers;
  const roundToUnit = pricing.roundTo;

  return {
    perPerson: roundTo(perPersonRaw, roundToUnit),
    total: roundTo(totalRaw, roundToUnit),
    label: "Indicative",
    days,
    travellers,
    style: config.style,
    inputs: {
      baseDays: pkg.baseDays,
      startingBudgetInr: pkg.startingBudgetInr,
      extraDayInr: pkg.extraDayInr,
      dayDelta,
      styleFactor,
      groupFactor,
      clampedDays: days,
    },
  };
}

export function budgetStyleForPackage(style: PackageStyle): "Budget-friendly" | "Balanced" | "Premium" {
  if (style === "budget") return "Budget-friendly";
  if (style === "premium") return "Premium";
  return "Balanced";
}

export function accommodationForStyle(style: PackageStyle): string[] {
  if (style === "budget") return ["Hostel", "Budget Hotel"];
  if (style === "premium") return ["Resort", "Luxury"];
  return ["Hotel"];
}
