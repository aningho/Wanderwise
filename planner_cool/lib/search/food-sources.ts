import { resolveDestinationCountry } from "@/lib/geo/countries";

export const GLOBAL_FOOD_DOMAINS = [
  "tripadvisor.com",
  "timeout.com",
  "guide.michelin.com",
  "lonelyplanet.com",
  "eater.com",
  "cntraveler.com",
];

export const COUNTRY_FOOD_DOMAINS: Record<string, string[]> = {};

export type FoodSourceQuery = {
  query: string;
  domains?: string[];
};

export type FoodSourcePlan = {
  mode: "india" | "foreign";
  queries: FoodSourceQuery[];
};

export type FoodSourceInput = {
  destination: string;
  country?: string | null;
  iso2?: string | null;
  currency?: string | null;
  isForeign?: boolean;
  foodPreference?: string | null;
  dietaryRestriction?: string | null;
  allergies?: string | null;
  wantsMany?: boolean;
  monthYear?: string;
};

function dietText(input: FoodSourceInput): string {
  return `${input.foodPreference ?? ""} ${input.dietaryRestriction ?? ""} ${input.allergies ?? ""}`.toLowerCase();
}

function isVegetarian(input: FoodSourceInput): boolean {
  return /veg|jain/.test(dietText(input));
}

function isVegan(input: FoodSourceInput): boolean {
  return /vegan/.test(dietText(input));
}

function isHalal(input: FoodSourceInput): boolean {
  return /halal/.test(dietText(input));
}

function indiaQueries(input: FoodSourceInput): string[] {
  const food =
    input.foodPreference && input.foodPreference.toLowerCase() !== "no preference"
      ? input.foodPreference.toLowerCase()
      : "";
  const restrictions = [input.dietaryRestriction, input.allergies]
    .filter(Boolean)
    .join(" ");
  const city = input.destination.trim();
  const dates = input.monthYear ?? "";
  return [
    `best ${food} restaurants ${city} price for two ${restrictions}`
      .replace(/\s+/g, " ")
      .trim(),
    `street food ${city} famous dishes price ${dates}`.replace(/\s+/g, " ").trim(),
    input.wantsMany ? `breakfast cafes sweet shops ${city} local dishes` : "",
    input.wantsMany ? `best dinner restaurants ${city} local thali ${restrictions}` : "",
  ]
    .map((query) => query.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function foreignQueries(input: FoodSourceInput, countryName: string): string[] {
  const city = input.destination.trim();
  const currency = input.currency ?? "local currency";
  const where = countryName ? `${city} ${countryName}` : city;
  const diet = isHalal(input)
    ? "halal "
    : isVegan(input) || isVegetarian(input)
      ? "vegetarian friendly "
      : "";
  const first = `best local ${diet}restaurants ${where} average meal price ${currency}`
    .replace(/\s+/g, " ")
    .trim();
  const second = `${city} street food hawker food famous dishes price`
    .replace(/\s+/g, " ")
    .trim();
  if (!input.wantsMany) return [first, second];

  const third = `${city} breakfast cafes brunch`.replace(/\s+/g, " ").trim();
  const fourth =
    isVegan(input) || isVegetarian(input)
      ? `Indian vegetarian restaurants ${city}`
      : isHalal(input)
        ? `halal restaurants ${city}`
        : `${city} dinner restaurants local cuisine`;
  return [first, second, third, fourth.replace(/\s+/g, " ").trim()];
}

export function foodSourcePlan(input: FoodSourceInput): FoodSourcePlan {
  const resolution = resolveDestinationCountry({
    destination: input.destination,
    country: input.country,
  });
  const iso2 = input.iso2 ?? resolution.iso2;
  const isForeign = input.isForeign ?? (iso2 ? resolution.isForeign : true);

  if (iso2 === "IN" && !isForeign) {
    return {
      mode: "india",
      queries: indiaQueries(input).map((query) => ({ query })),
    };
  }

  const countryName = input.country ?? resolution.countryName ?? "";
  const queries = foreignQueries(input, countryName);
  const localDomains = iso2 ? COUNTRY_FOOD_DOMAINS[iso2] ?? [] : [];
  const domains = localDomains.length ? localDomains : GLOBAL_FOOD_DOMAINS;
  return {
    mode: "foreign",
    queries: queries.map((query, index) => ({
      query,
      ...(index === 1 && domains.length ? { domains } : {}),
    })),
  };
}
