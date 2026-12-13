export type ExploreScope = "mix" | "india" | "abroad";

export type ExploreIdeaScope = "domestic" | "international";

export type ExploreTravelChip = {
  label: string;
  mode: "air" | "surface";
  distanceKm: number;
};

export type ExploreIdea = {
  city: string;
  country: string;
  countryIso2: string | null;
  scope: ExploreIdeaScope;
  highlights: string[];
  lesserKnownPick: string;
  whyItFits: string;
  idealDays: number;
  bestMonths: string;
  packageId?: string;
  travel?: ExploreTravelChip;
};

export type ExploreResponse = {
  ideas: ExploreIdea[];
  homeCountry: string;
  scope: ExploreScope;
  generatedAt: string;
  cached: boolean;
  source: "gemini" | "packages";
};

export type ExploreRequest = {
  q: string;
  from?: string;
  scope: ExploreScope;
};
