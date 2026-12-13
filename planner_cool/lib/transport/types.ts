import type { LatLng } from "@/lib/geo/airports";
import type { RegionCode } from "@/lib/geo/countries";

export type TransportMode = "train" | "coach" | "flight" | "drive" | "ferry";
export type FareStatus = "found" | "estimate" | "na";
export type TransportSource = "transitous" | "db" | "estimator";

export type TransportFare = {
  minInr: number;
  maxInr: number;
  localMin?: number;
  localMax?: number;
  currency?: string;
};

export type TransportLinks = {
  googleMaps: string;
  rome2rio: string;
  operator?: string[];
  flights?: string;
};

export type TransportOption = {
  mode: TransportMode;
  durationMinutes: number;
  transfers?: number;
  operators?: string[];
  fare?: TransportFare;
  fareStatus: FareStatus;
  source: TransportSource;
  links: TransportLinks;
  checkedAt: string;
};

export type IntercityLegInput = {
  from: string;
  to: string;
  fromCoords: LatLng;
  toCoords: LatLng;
  region?: RegionCode;
  fromCountryIso2?: string;
  toCountryIso2?: string;
  date?: string;
  fromAirport?: string;
  toAirport?: string;
};

export type IntercityLeg = {
  from: string;
  to: string;
  fromCoords: LatLng;
  toCoords: LatLng;
  distanceKm: number;
  region?: RegionCode;
  options: TransportOption[];
  chosenMode: TransportMode;
};

export type IntercityResult = {
  legs: IntercityLeg[];
  requests: { transitous: number; db: number };
};
