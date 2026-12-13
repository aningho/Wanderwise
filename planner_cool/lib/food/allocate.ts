import { todayISO } from "@/lib/dates";
import type { TripTargets } from "@/lib/ai/trip-targets";
import {
  conflictsWithDiet,
  cuisineFromTypes,
  dietaryScore,
  fitsSlot,
} from "@/lib/food/categories";
import type { FoodCandidate, FoodSlot } from "@/lib/food/types";
import type { RateInfo } from "@/lib/currency/rates";
import { convertToInr } from "@/lib/currency/rates";
import type {
  CleanFoodDay,
  CleanFoodPlace,
} from "@/lib/schemas/enrichment";

export type FoodDayShape = {
  day: number;
  availability: "full" | "arrival" | "departure";
};

export type AllocateFoodInput = {
  candidates: FoodCandidate[];
  mustTry: string[];
  days: FoodDayShape[];
  targets: TripTargets;
  city: string;
  countryName?: string | null;
  currency: string;
  rate: RateInfo | null;
  budgetPerMealInr?: number | null;
  foodPreference?: string | null;
  dietaryRestriction?: string | null;
  allergies?: string | null;
};

export type FoodAllocation = {
  days: CleanFoodDay[];
  mustTry: string[];
  realCount: number;
  dishStopCount: number;
  foundPriceCount: number;
};

const DAY_SLOTS: FoodSlot[] = ["breakfast", "lunch", "snack", "dinner"];

function unitFor(value: FoodCandidate["priceUnit"]): CleanFoodPlace["priceUnit"] {
  if (value === "per_person") return "per person";
  if (value === "per_dish") return "per dish";
  if (value === "for_two") return "for two";
  return null;
}

function priceForCandidate(
  candidate: FoodCandidate,
  input: AllocateFoodInput,
): { local: number | null; inr: number | null; inrMax: number | null } {
  const local = candidate.priceLocal?.min ?? candidate.priceLocal?.max ?? null;
  const currency = candidate.priceLocal?.currency ?? input.currency;
  if (local === null || currency !== input.currency || !input.rate) {
    return { local, inr: null, inrMax: null };
  }
  const inr = convertToInr(local, input.rate);
  const max = candidate.priceLocal?.max ?? null;
  return {
    local,
    inr,
    inrMax: max !== null ? convertToInr(max, input.rate) : inr,
  };
}

function mapsSearch(name: string, city: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${city}`)}`;
}

function placeFromCandidate(
  candidate: FoodCandidate,
  input: AllocateFoodInput,
  repeat: boolean,
): CleanFoodPlace {
  const price = priceForCandidate(candidate, input);
  const tags = [...(candidate.dietaryTags ?? [])];
  if (repeat) tags.push("Repeat visit");
  if (candidate.priceStatus === "estimate") tags.push("Estimate");
  const displayTags = tags.filter((tag) => /repeat visit/i.test(tag));
  const cuisine =
    candidate.cuisine ??
    cuisineFromTypes(candidate.types ?? []) ??
    (candidate.source === "general" ? "local" : null);
  return {
    name: candidate.name,
    type: cuisine?.toLowerCase() ?? "restaurant",
    area: candidate.area ?? input.city,
    cuisine,
    vegFriendly: candidate.dietaryTags.some((tag) => /vegetarian|vegan/.test(tag))
      ? "yes"
      : "unknown",
    famousFor: [...(candidate.signatureDishes ?? []), ...displayTags].slice(0, 4),
    typicalPrice: price.inr,
    priceUnit: unitFor(candidate.priceUnit),
    priceStatus: candidate.priceStatus,
    rating: candidate.rating ?? null,
    mapsLink: candidate.mapsUrl ?? mapsSearch(candidate.name, input.city),
    sourceName: candidate.sourceName ?? null,
    sourceUrl: candidate.sourceUrl ?? null,
    checkedAt: candidate.checkedAt ?? todayISO(),
    priceLocal: price.local,
    priceLocalMax: candidate.priceLocal?.max ?? null,
    priceInr: price.inr,
    priceInrMax: price.inrMax,
    currency: candidate.priceLocal?.currency ?? input.currency,
    priceLevel: candidate.priceLevel ?? null,
    ratingCount: candidate.ratingCount ?? null,
    source: candidate.source,
    placeId: candidate.placeId ?? null,
    rateSource: input.rate?.source ?? null,
    rateAsOf: input.rate?.asOf ?? null,
    tags,
  };
}

function dishStop(dish: string, slot: FoodSlot, input: AllocateFoodInput): CleanFoodPlace {
  const name = `Try ${dish} for ${slot} in ${input.city}`;
  return {
    name,
    type: "street food",
    area: input.city,
    cuisine: "local",
    vegFriendly: "unknown",
    famousFor: [`Local dish stop for ${slot}`, "Ask locals for a favourite stall"],
    typicalPrice: null,
    priceUnit: null,
    priceStatus: "na",
    rating: null,
    mapsLink: mapsSearch(`${dish} ${input.city}`, input.city),
    sourceName: null,
    sourceUrl: null,
    checkedAt: todayISO(),
    priceLocal: null,
    priceLocalMax: null,
    priceInr: null,
    priceInrMax: null,
    currency: null,
    priceLevel: null,
    ratingCount: null,
    source: "general",
    placeId: null,
    rateSource: null,
    rateAsOf: null,
    tags: ["Local dish stop"],
  };
}

function scoreCandidate(
  candidate: FoodCandidate,
  slot: FoodSlot,
  input: AllocateFoodInput,
  context: {
    usedInDay: Set<string>;
    usedCount: Map<string, number>;
    lastCuisine: string | null;
    lastSource: string | null;
  },
): number {
  if (conflictsWithDiet(candidate, input.foodPreference, input.dietaryRestriction)) {
    return Number.NEGATIVE_INFINITY;
  }
  if (context.usedInDay.has(candidate.id)) return Number.NEGATIVE_INFINITY;
  if ((context.usedCount.get(candidate.id) ?? 0) >= 2) return Number.NEGATIVE_INFINITY;

  const rating = candidate.rating ?? 4;
  const ratingCount = candidate.ratingCount ?? 500;
  let score =
    Math.log1p(ratingCount) +
    rating * 2 +
    dietaryScore(candidate, input.foodPreference, input.dietaryRestriction) * 2;

  if (!fitsSlot(candidate, slot)) score -= 3;
  if (candidate.source === "google_places") score += 2;
  else if (candidate.source === "tavily" && candidate.sourceUrl) score += 1.2;
  if (context.lastSource) {
    score += context.lastSource === candidate.source ? -3 : 3;
  }

  const price = priceForCandidate(candidate, input).inr;
  if (price !== null && input.budgetPerMealInr) {
    if (price > input.budgetPerMealInr * 1.8) score -= 6;
    else if (price > input.budgetPerMealInr * 1.25) score -= 3;
    else if (price <= input.budgetPerMealInr) score += 2;
  }

  const cuisine = candidate.cuisine ?? null;
  if (cuisine && context.lastCuisine && cuisine.toLowerCase() === context.lastCuisine) {
    score -= 2;
  }
  if ((context.usedCount.get(candidate.id) ?? 0) === 1) score -= 3;
  return score;
}

export function allocateFood(input: AllocateFoodInput): FoodAllocation {
  const candidates = input.candidates.filter(
    (candidate) => !conflictsWithDiet(candidate, input.foodPreference, input.dietaryRestriction),
  );
  const usedCount = new Map<string, number>();
  const dishes = input.mustTry.length ? input.mustTry : ["a local specialty"];
  let dishIndex = 0;
  let realCount = 0;
  let dishStopCount = 0;
  let foundPriceCount = 0;

  const days = input.days.map((day) => {
    const usedInDay = new Set<string>();
    let lastCuisine: string | null = null;
    let lastId: string | null = null;
    let lastSource: string | null = null;
    const slots = DAY_SLOTS;
    const places: Record<FoodSlot, CleanFoodPlace | null> = {
      breakfast: null,
      lunch: null,
      snack: null,
      dinner: null,
    };

    for (const slot of slots) {
      const scored = candidates
        .filter((candidate) => candidate.id !== lastId)
        .map((candidate) => ({
          candidate,
          score: scoreCandidate(candidate, slot, input, {
            usedInDay,
            usedCount,
            lastCuisine,
            lastSource,
          }),
        }))
        .filter((entry) => Number.isFinite(entry.score))
        .sort((a, b) => b.score - a.score);

      const chosen = scored[0]?.candidate ?? null;
      if (chosen) {
        const repeat = (usedCount.get(chosen.id) ?? 0) > 0;
        places[slot] = placeFromCandidate(chosen, input, repeat);
        usedInDay.add(chosen.id);
        usedCount.set(chosen.id, (usedCount.get(chosen.id) ?? 0) + 1);
        lastCuisine = chosen.cuisine?.toLowerCase() ?? null;
        lastId = chosen.id;
        lastSource = chosen.source;
        realCount += 1;
        if (places[slot]?.priceInr !== null && places[slot]?.priceInr !== undefined) {
          foundPriceCount += 1;
        }
      } else {
        const dish = dishes[dishIndex % dishes.length];
        dishIndex += 1;
        places[slot] = dishStop(dish, slot, input);
        dishStopCount += 1;
      }
    }

    return {
      day: day.day,
      breakfast: places.breakfast,
      lunch: places.lunch,
      dinner: places.dinner,
      snacks: places.snack,
    };
  });

  return {
    days,
    mustTry: input.mustTry.slice(0, 5),
    realCount,
    dishStopCount,
    foundPriceCount,
  };
}
