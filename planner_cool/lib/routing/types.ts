export type LatLng = { lat: number; lng: number };

export type RoutingSource = "osrm" | "mixed" | "estimate";

export type PlacePin = "first" | "last";

export type RoutingPlace = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  score: number;
  visitMinutes: number;
  pin?: PlacePin;
  lockedDay?: number;
  opensAt?: number | null;
  closesAt?: number | null;
  extraKind?: string;
};

export type StoredMatrix = {
  ids: string[];
  minutes: number[][];
};

export type TravelMatrix = {
  ids: string[];
  size: number;
  t: Float32Array;
  s: Float32Array;
  source: RoutingSource;
  estimatedCells: number;
  timeFactor: number;
};

export type PlanRouting = {
  source: RoutingSource;
  timeFactor: number;
  matrix: StoredMatrix;
  generatedAt: string;
};
