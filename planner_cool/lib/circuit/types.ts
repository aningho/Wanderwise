import type { IntercityLegInput } from "@/lib/transport/types";

export type CircuitRole = "hub" | "culture" | "nature" | "coast" | "village";

export type CircuitCity = {
  name: string;
  nights: number;
  role: CircuitRole;
  whyThisMix: string;
  famousAnchors: string[];
  gemThemes: string[];
  countryIso2: string;
  lat: number;
  lng: number;
  airport?: string | null;
};

export type CircuitSuggestion = {
  cities: CircuitCity[];
  notes: string;
  geminiCalls: number;
  preset: boolean;
};

export type CircuitOptimization = {
  arrival: string;
  departure: string;
  order: CircuitCity[];
  legs: IntercityLegInput[];
  openJaw: boolean;
  totalIntercityMinutes: number;
};

export type CircuitPlanData = {
  cities: {
    name: string;
    nights: number;
    role: CircuitRole;
    airport: string | null;
    countryIso2: string;
  }[];
  arrival: string;
  departure: string;
  openJaw: boolean;
  totalIntercityMinutes: number;
};
