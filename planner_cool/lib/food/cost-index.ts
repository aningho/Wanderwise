import { tierFor } from "@/lib/enrichment/fallback";

export type MealEstimate = {
  budget: number;
  mid: number;
  high: number;
};

export const MEAL_COST_INDEX_AS_OF = "2026-12-13";

const DEFAULT_ESTIMATE: MealEstimate = { budget: 800, mid: 1800, high: 4000 };

export const MEAL_COST_INDEX: Record<string, MealEstimate> = {
  IN: { budget: 200, mid: 500, high: 1200 },
  SG: { budget: 500, mid: 1200, high: 3000 },
  TH: { budget: 250, mid: 700, high: 1800 },
  AE: { budget: 500, mid: 1200, high: 3000 },
  MY: { budget: 250, mid: 650, high: 1800 },
  ID: { budget: 200, mid: 500, high: 1400 },
  LK: { budget: 200, mid: 500, high: 1200 },
  NP: { budget: 150, mid: 400, high: 1000 },
  MV: { budget: 700, mid: 1500, high: 3500 },
  JP: { budget: 700, mid: 1600, high: 4000 },
  KR: { budget: 600, mid: 1400, high: 3500 },
  VN: { budget: 200, mid: 500, high: 1200 },
  FR: { budget: 1200, mid: 2500, high: 5000 },
  GB: { budget: 1000, mid: 2200, high: 4500 },
  US: { budget: 1200, mid: 2800, high: 5500 },
  AU: { budget: 1000, mid: 2200, high: 4500 },
  CA: { budget: 1000, mid: 2200, high: 4500 },
  NZ: { budget: 1000, mid: 2200, high: 4500 },
  CH: { budget: 1400, mid: 3000, high: 6000 },
  DE: { budget: 1000, mid: 2200, high: 4500 },
  ES: { budget: 900, mid: 2000, high: 4200 },
  IT: { budget: 900, mid: 2000, high: 4200 },
  PT: { budget: 800, mid: 1800, high: 3800 },
  NL: { budget: 1000, mid: 2200, high: 4500 },
  BE: { budget: 1000, mid: 2200, high: 4500 },
  AT: { budget: 1000, mid: 2200, high: 4500 },
  IE: { budget: 1000, mid: 2200, high: 4500 },
  TR: { budget: 350, mid: 900, high: 2200 },
  QA: { budget: 600, mid: 1400, high: 3500 },
  SA: { budget: 500, mid: 1200, high: 3000 },
  OM: { budget: 500, mid: 1200, high: 3000 },
  BH: { budget: 600, mid: 1400, high: 3200 },
  KW: { budget: 700, mid: 1600, high: 3800 },
  BT: { budget: 250, mid: 600, high: 1500 },
  BD: { budget: 150, mid: 400, high: 1000 },
  MM: { budget: 150, mid: 400, high: 1000 },
  KH: { budget: 150, mid: 400, high: 1000 },
  PH: { budget: 250, mid: 600, high: 1500 },
  TW: { budget: 400, mid: 1000, high: 2500 },
  HK: { budget: 600, mid: 1400, high: 3200 },
  EG: { budget: 200, mid: 500, high: 1200 },
  ZA: { budget: 300, mid: 800, high: 2000 },
  KE: { budget: 250, mid: 600, high: 1500 },
  MU: { budget: 400, mid: 1000, high: 2500 },
  SC: { budget: 700, mid: 1600, high: 3800 },
  BR: { budget: 400, mid: 1000, high: 2500 },
  MX: { budget: 350, mid: 900, high: 2200 },
  AR: { budget: 350, mid: 900, high: 2200 },
  PE: { budget: 300, mid: 800, high: 2000 },
  CL: { budget: 400, mid: 1000, high: 2500 },
  CO: { budget: 300, mid: 800, high: 2000 },
  NO: { budget: 1200, mid: 2600, high: 5200 },
  SE: { budget: 1000, mid: 2200, high: 4500 },
  DK: { budget: 1100, mid: 2400, high: 4800 },
  FI: { budget: 1000, mid: 2200, high: 4500 },
  PL: { budget: 500, mid: 1200, high: 2800 },
  CZ: { budget: 500, mid: 1200, high: 2800 },
  HU: { budget: 450, mid: 1100, high: 2600 },
  IL: { budget: 800, mid: 1900, high: 4200 },
  JO: { budget: 400, mid: 1000, high: 2400 },
  MA: { budget: 300, mid: 800, high: 2000 },
  TN: { budget: 300, mid: 800, high: 2000 },
  FJ: { budget: 600, mid: 1400, high: 3200 },
  BN: { budget: 500, mid: 1200, high: 3000 },
  KZ: { budget: 400, mid: 1000, high: 2500 },
  UZ: { budget: 250, mid: 600, high: 1500 },
  GE: { budget: 350, mid: 900, high: 2200 },
  AM: { budget: 300, mid: 800, high: 2000 },
  AZ: { budget: 350, mid: 900, high: 2200 },
  RU: { budget: 400, mid: 1000, high: 2500 },
  UA: { budget: 350, mid: 900, high: 2200 },
  RO: { budget: 400, mid: 1000, high: 2500 },
  BG: { budget: 400, mid: 1000, high: 2500 },
  HR: { budget: 700, mid: 1600, high: 3800 },
  SI: { budget: 700, mid: 1600, high: 3800 },
  SK: { budget: 500, mid: 1200, high: 2800 },
  EE: { budget: 600, mid: 1400, high: 3200 },
  LV: { budget: 550, mid: 1300, high: 3000 },
  LT: { budget: 550, mid: 1300, high: 3000 },
  IS: { budget: 1200, mid: 2600, high: 5200 },
  LU: { budget: 1100, mid: 2400, high: 4800 },
  MT: { budget: 800, mid: 1800, high: 4000 },
  CY: { budget: 800, mid: 1800, high: 4000 },
  AL: { budget: 350, mid: 900, high: 2200 },
  RS: { budget: 350, mid: 900, high: 2200 },
  BA: { budget: 350, mid: 900, high: 2200 },
  MK: { budget: 300, mid: 800, high: 2000 },
  ME: { budget: 600, mid: 1400, high: 3200 },
  MD: { budget: 300, mid: 800, high: 2000 },
};

export function mealEstimateFor(iso2: string | null | undefined): MealEstimate {
  return (iso2 ? MEAL_COST_INDEX[iso2.toUpperCase()] : undefined) ?? DEFAULT_ESTIMATE;
}

export function mealEstimateInr(
  iso2: string | null | undefined,
  budgetStyle?: string | null,
  strict = false,
): { amount: number; asOf: string; tier: "budget" | "mid" | "premium" } {
  const estimate = mealEstimateFor(iso2);
  const tier = tierFor(budgetStyle);
  const amount = strict
    ? estimate.high
    : tier === "budget"
      ? estimate.budget
      : tier === "premium"
        ? estimate.high
        : estimate.mid;
  return { amount, asOf: MEAL_COST_INDEX_AS_OF, tier };
}
