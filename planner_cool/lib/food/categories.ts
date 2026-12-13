import type { FoodCandidate, FoodSlot } from "@/lib/food/types";

export const FOOD_TYPES = new Set([
  "acai_shop", "afghani_restaurant", "african_restaurant", "american_restaurant",
  "argentinian_restaurant", "asian_fusion_restaurant", "asian_restaurant",
  "australian_restaurant", "austrian_restaurant", "bagel_shop", "bakery",
  "bangladeshi_restaurant", "bar", "bar_and_grill", "barbecue_restaurant",
  "basque_restaurant", "bavarian_restaurant", "beer_garden", "belgian_restaurant",
  "bistro", "brazilian_restaurant", "breakfast_restaurant", "brewery", "brewpub",
  "british_restaurant", "brunch_restaurant", "buffet_restaurant", "burmese_restaurant",
  "burrito_restaurant", "cafe", "cafeteria", "cajun_restaurant", "cake_shop",
  "californian_restaurant", "cambodian_restaurant", "candy_store",
  "cantonese_restaurant", "caribbean_restaurant", "cat_cafe", "chicken_restaurant",
  "chicken_wings_restaurant", "chilean_restaurant", "chinese_noodle_restaurant",
  "chinese_restaurant", "chocolate_factory", "chocolate_shop", "cocktail_bar",
  "coffee_roastery", "coffee_shop", "coffee_stand", "colombian_restaurant",
  "confectionery", "croatian_restaurant", "cuban_restaurant", "czech_restaurant",
  "danish_restaurant", "deli", "dessert_restaurant", "dessert_shop",
  "dim_sum_restaurant", "diner", "dog_cafe", "donut_shop", "dumpling_restaurant",
  "dutch_restaurant", "eastern_european_restaurant", "ethiopian_restaurant",
  "european_restaurant", "falafel_restaurant", "family_restaurant",
  "fast_food_restaurant", "filipino_restaurant", "fine_dining_restaurant",
  "fish_and_chips_restaurant", "fondue_restaurant", "food_court",
  "french_restaurant", "fusion_restaurant", "gastropub", "german_restaurant",
  "greek_restaurant", "gyro_restaurant", "halal_restaurant", "hamburger_restaurant",
  "hawaiian_restaurant", "hookah_bar", "hot_dog_restaurant", "hot_dog_stand",
  "hot_pot_restaurant", "hungarian_restaurant", "ice_cream_shop",
  "indian_restaurant", "indonesian_restaurant", "irish_pub", "irish_restaurant",
  "israeli_restaurant", "italian_restaurant", "japanese_curry_restaurant",
  "japanese_izakaya_restaurant", "japanese_restaurant", "juice_shop",
  "kebab_shop", "korean_barbecue_restaurant", "korean_restaurant",
  "latin_american_restaurant", "lebanese_restaurant", "lounge_bar",
  "malaysian_restaurant", "meal_delivery", "meal_takeaway",
  "mediterranean_restaurant", "mexican_restaurant", "middle_eastern_restaurant",
  "mongolian_barbecue_restaurant", "moroccan_restaurant", "noodle_shop",
  "north_indian_restaurant", "oyster_bar_restaurant", "pakistani_restaurant",
  "pastry_shop", "persian_restaurant", "peruvian_restaurant", "pizza_delivery",
  "pizza_restaurant", "polish_restaurant", "portuguese_restaurant", "pub",
  "ramen_restaurant", "restaurant", "romanian_restaurant", "russian_restaurant",
  "salad_shop", "sandwich_shop", "scandinavian_restaurant", "seafood_restaurant",
  "shawarma_restaurant", "snack_bar", "soul_food_restaurant", "soup_restaurant",
  "south_american_restaurant", "south_indian_restaurant",
  "southwestern_us_restaurant", "spanish_restaurant", "sports_bar",
  "sri_lankan_restaurant", "steak_house", "sushi_restaurant", "swiss_restaurant",
  "taco_restaurant", "taiwanese_restaurant", "tapas_restaurant", "tea_house",
  "tex_mex_restaurant", "thai_restaurant", "tibetan_restaurant",
  "tonkatsu_restaurant", "turkish_restaurant", "ukrainian_restaurant",
  "vegan_restaurant", "vegetarian_restaurant", "vietnamese_restaurant",
  "western_restaurant", "wine_bar", "winery", "yakiniku_restaurant",
  "yakitori_restaurant",
]);

export const FOOD_HINT_TYPES = new Set(["food", "establishment", "market"]);

const BREAKFAST_TYPES = new Set([
  "breakfast_restaurant", "brunch_restaurant", "cafe", "bakery", "coffee_shop",
  "coffee_stand", "coffee_roastery", "tea_house", "dessert_shop",
  "dessert_restaurant", "cake_shop", "pastry_shop", "donut_shop", "bagel_shop",
  "chocolate_shop", "confectionery", "juice_shop", "cat_cafe", "dog_cafe",
]);

const SNACK_TYPES = new Set([
  "cafe", "bakery", "dessert_restaurant", "dessert_shop", "ice_cream_shop",
  "tea_house", "coffee_shop", "coffee_stand", "juice_shop", "snack_bar",
  "food_court", "market", "fast_food_restaurant", "meal_takeaway", "cake_shop",
  "pastry_shop", "donut_shop", "chocolate_shop", "confectionery", "candy_store",
  "acai_shop",
]);

const VEGETARIAN_FRIENDLY_TYPES = new Set([
  "vegetarian_restaurant", "vegan_restaurant", "indian_restaurant",
  "south_indian_restaurant", "north_indian_restaurant", "salad_shop",
  "juice_shop", "acai_shop",
]);

const VEGAN_FRIENDLY_TYPES = new Set(["vegan_restaurant", "salad_shop", "acai_shop"]);

const MEAT_CONFLICT_TYPES = new Set([
  "steak_house", "barbecue_restaurant", "chicken_restaurant",
  "chicken_wings_restaurant", "seafood_restaurant", "oyster_bar_restaurant",
  "fish_and_chips_restaurant",
]);

const MEAT_NAME_PATTERN =
  /\b(steak|steakhouse|barbecue|bbq|charcoal chicken|seafood|oyster|meat|grill house|chicken shop)\b/i;

const BREAKFAST_NAME_PATTERN =
  /\b(breakfast|brunch|cafe|coffee|bakery|toast|kaya|bagel|croissant|pastry|bakes)\b/i;

const SNACK_NAME_PATTERN =
  /\b(cafe|coffee|tea|dessert|ice cream|juice|snack|bakery|sweet|market|food court|hawker|toast|kaya|gelato)\b/i;

export function normalizeFoodText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function candidateTypes(candidate: Pick<FoodCandidate, "types">): string[] {
  return (candidate.types ?? []).filter(Boolean);
}

export function isFoodType(type: string): boolean {
  return FOOD_TYPES.has(type);
}

export function isFoodCandidate(candidate: {
  name: string;
  types?: string[];
  primaryType?: string | null;
}): boolean {
  const types = [candidate.primaryType ?? "", ...(candidate.types ?? [])].filter(Boolean);
  if (types.some((type) => isFoodType(type) || FOOD_HINT_TYPES.has(type))) return true;
  return /\b(restaurant|cafe|coffee|bakery|bistro|kitchen|diner|eatery|food court|hawker|market|tea house|dessert|ice cream|juice|snack)\b/i.test(
    candidate.name,
  );
}

export function fitsSlot(candidate: FoodCandidate, slot: FoodSlot): boolean {
  const types = candidateTypes(candidate);
  const name = candidate.name;
  if (slot === "breakfast") {
    return (
      types.some((type) => BREAKFAST_TYPES.has(type)) ||
      BREAKFAST_NAME_PATTERN.test(name)
    );
  }
  if (slot === "snack") {
    return (
      types.some((type) => SNACK_TYPES.has(type)) ||
      SNACK_NAME_PATTERN.test(name)
    );
  }
  return isFoodCandidate({ name, types }) && !types.includes("candy_store");
}

export function dietaryTagsFor(
  candidate: Pick<FoodCandidate, "name" | "types">,
  preference?: string | null,
  restriction?: string | null,
): string[] {
  const types = candidateTypes(candidate);
  const tags = new Set<string>();
  if (types.includes("vegetarian_restaurant")) tags.add("vegetarian");
  if (types.includes("vegan_restaurant")) tags.add("vegan");
  if (types.includes("halal_restaurant") || /\bhalal\b/i.test(candidate.name)) {
    tags.add("halal");
  }
  if (types.includes("indian_restaurant")) tags.add("indian");
  const preferenceText = `${preference ?? ""} ${restriction ?? ""}`.toLowerCase();
  if (/veg|jain/.test(preferenceText)) tags.add("vegetarian-friendly");
  if (/vegan/.test(preferenceText)) tags.add("vegan-friendly");
  if (/halal/.test(preferenceText)) tags.add("halal-friendly");
  return Array.from(tags);
}

export function conflictsWithDiet(
  candidate: Pick<FoodCandidate, "name" | "types">,
  preference?: string | null,
  restriction?: string | null,
): boolean {
  const text = `${preference ?? ""} ${restriction ?? ""}`.toLowerCase();
  const vegetarian = /veg|jain/.test(text);
  if (!vegetarian) return false;
  const types = candidateTypes(candidate);
  if (types.some((type) => MEAT_CONFLICT_TYPES.has(type))) return true;
  return MEAT_NAME_PATTERN.test(candidate.name);
}

export function dietaryScore(
  candidate: Pick<FoodCandidate, "name" | "types">,
  preference?: string | null,
  restriction?: string | null,
): number {
  if (conflictsWithDiet(candidate, preference, restriction)) return -10;
  const text = `${preference ?? ""} ${restriction ?? ""}`.toLowerCase();
  const types = candidateTypes(candidate);
  if (/vegan/.test(text) && types.some((type) => VEGAN_FRIENDLY_TYPES.has(type))) return 3;
  if (/veg|jain/.test(text) && types.some((type) => VEGETARIAN_FRIENDLY_TYPES.has(type))) {
    return 2;
  }
  if (/halal/.test(text) && types.includes("halal_restaurant")) return 3;
  return 0;
}

export function cuisineFromTypes(types: string[], primaryType?: string | null): string | null {
  const preferred = primaryType && isFoodType(primaryType) ? primaryType : types.find(isFoodType);
  if (!preferred) return null;
  if (preferred === "food_court") return "Food court";
  if (preferred === "meal_takeaway") return "Takeaway";
  if (preferred === "restaurant") return "Restaurant";
  return preferred
    .replace(/_restaurant$/, "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function priceLevelChip(priceLevel?: string | null): string | null {
  if (priceLevel === "PRICE_LEVEL_FREE") return "Free";
  if (priceLevel === "PRICE_LEVEL_INEXPENSIVE") return "$";
  if (priceLevel === "PRICE_LEVEL_MODERATE") return "$$";
  if (priceLevel === "PRICE_LEVEL_EXPENSIVE") return "$$$";
  if (priceLevel === "PRICE_LEVEL_VERY_EXPENSIVE") return "$$$$";
  return null;
}

export function priceLevelOrder(priceLevel?: string | null): number {
  if (priceLevel === "PRICE_LEVEL_FREE") return 1;
  if (priceLevel === "PRICE_LEVEL_INEXPENSIVE") return 1;
  if (priceLevel === "PRICE_LEVEL_MODERATE") return 2;
  if (priceLevel === "PRICE_LEVEL_EXPENSIVE") return 3;
  if (priceLevel === "PRICE_LEVEL_VERY_EXPENSIVE") return 4;
  return 2;
}
