export type FoodSource = "google_places" | "tavily" | "general";

export type FoodPriceUnit = "per_person" | "per_dish" | "for_two" | "unknown";

export type FoodSlot = "breakfast" | "lunch" | "snack" | "dinner";

export type FoodPriceLocal = {
  min?: number;
  max?: number;
  currency: string;
};

export type FoodLocation = {
  lat: number;
  lng: number;
};

export type FoodCandidate = {
  id: string;
  name: string;
  source: FoodSource;
  placeId?: string | null;
  area?: string | null;
  cuisine?: string | null;
  types?: string[];
  rating?: number | null;
  ratingCount?: number | null;
  priceLevel?: string | null;
  priceLocal?: FoodPriceLocal | null;
  priceUnit?: FoodPriceUnit;
  priceStatus: "found" | "estimate" | "na";
  dietaryTags: string[];
  mapsUrl?: string | null;
  sourceName?: string | null;
  sourceUrl?: string | null;
  checkedAt: string;
  location?: FoodLocation;
  signatureDishes?: string[];
  repeat?: boolean;
};

export type FoodCandidatePublic = Omit<FoodCandidate, "location">;

export function publicFoodCandidate(candidate: FoodCandidate): FoodCandidatePublic {
  const copy: FoodCandidate = { ...candidate };
  delete copy.location;
  return copy;
}

export type FoodSearchMode = "foreign" | "all" | "off";

export type FoodSearchInput = {
  city: string;
  country: string | null;
  iso2: string | null;
  currency: string | null;
  foodDays: number;
  foodPreference?: string | null;
  dietaryRestriction?: string | null;
  allergies?: string | null;
  isForeign: boolean;
  signal?: AbortSignal;
  shouldStop?: () => boolean;
};

export type FoodSearchResult = {
  candidates: FoodCandidate[];
  requestsUsed: number;
  mode: FoodSearchMode;
  issue: string | null;
};
