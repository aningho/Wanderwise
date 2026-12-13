import type { PlanPlace, PlaceSource } from "@/lib/schemas/plan";

export type LocationPoint = { lat: number; lng: number };

export type ExtraKind =
  | "sunrise"
  | "sunset"
  | "mall"
  | "market"
  | "nightlife"
  | "night_market"
  | "family_night";

export type DayAvailability = "full" | "arrival" | "departure";

export type DayExtra = {
  kind: ExtraKind;
  reason: string;
};

export type DayShape = {
  day: number;
  availability: DayAvailability;
  touristPlaces: number;
  extras: DayExtra[];
};

export type TripShape = {
  days: DayShape[];
  notes: string;
};

export type PlacePriceRange = {
  min?: number;
  max?: number;
  currency?: string;
};

export type PlacePoolItem = PlanPlace & {
  tier?: "anchor" | "gem";
  types: string[];
  primaryType: string | null;
  businessStatus?: string | null;
  location?: LocationPoint;
  openingHours?: string[];
  kind?: "tourist" | "extra";
  priceLevel?: string | null;
  priceRange?: PlacePriceRange | null;
};

export type PublicPlace = PlanPlace;

export type ResolvedExtra = {
  kind: ExtraKind;
  reason: string;
  name: string;
  place: PublicPlace | null;
  generic: boolean;
  location?: LocationPoint;
};

export type AssignedDay = {
  day: number;
  availability: DayAvailability;
  touristPlaces: PlacePoolItem[];
  extras: ResolvedExtra[];
};

export type PlannedDay = {
  day: number;
  availability: DayAvailability;
  places: PlacePoolItem[];
  extras: ResolvedExtra[];
  city?: string;
  transferMinutes?: number;
};

export type PlacesFallback = "none" | "partial" | "full";

export type PlaceSourceCounts = {
  google_places: number;
  ai: number;
};

export type PlaceRequestStats = {
  requestsUsed: number;
  fallback: PlacesFallback;
  sources: PlaceSourceCounts;
};

export type PlaceSearchKind = "tourist" | "extras" | "food";

export type PlaceSearchResult = {
  places: PlacePoolItem[];
  nextPageToken: string | null;
  kind: PlaceSearchKind;
};

export type { PlaceSource };
