export type FoodQueryInput = {
  city: string;
  country: string | null;
  foodPreference?: string | null;
  dietaryRestriction?: string | null;
  allergies?: string | null;
};

function placePhrase(input: FoodQueryInput): string {
  return input.country ? `${input.city}, ${input.country}` : input.city;
}

function dietText(input: FoodQueryInput): string {
  return `${input.foodPreference ?? ""} ${input.dietaryRestriction ?? ""}`.toLowerCase();
}

export function isVegetarianPreference(input: FoodQueryInput): boolean {
  return /veg|jain/.test(dietText(input));
}

export function isVeganPreference(input: FoodQueryInput): boolean {
  return /vegan/.test(dietText(input));
}

export function isHalalPreference(input: FoodQueryInput): boolean {
  return /halal/.test(dietText(input));
}

export function buildFoodQueries(input: FoodQueryInput): { first: string; second: string } {
  const place = placePhrase(input);
  if (isHalalPreference(input)) {
    return {
      first: `halal restaurants in ${place}`,
      second: `halal street food and cafes in ${input.city}`,
    };
  }
  if (isVeganPreference(input)) {
    return {
      first: `vegetarian and vegan friendly restaurants in ${place}`,
      second: `Indian vegetarian restaurants in ${input.city}`,
    };
  }
  if (isVegetarianPreference(input)) {
    return {
      first: `vegetarian and vegan friendly restaurants in ${place}`,
      second: `Indian vegetarian restaurants in ${input.city}`,
    };
  }
  return {
    first: `best local restaurants, street food and cafes in ${place}`,
    second: `best breakfast cafes and bakeries in ${input.city}`,
  };
}
