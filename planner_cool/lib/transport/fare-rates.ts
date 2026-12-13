import type { RegionCode } from "@/lib/geo/countries";
import type { TransportMode } from "@/lib/transport/types";

export type UsdRange = readonly [number, number];

export const FARE_RATES_USD_PER_KM: Record<TransportMode, Record<RegionCode, UsdRange>> = {
  train: {
    WE: [0.15, 0.25],
    EE: [0.03, 0.08],
    EA: [0.06, 0.14],
    SEA: [0.03, 0.08],
    ME: [0.04, 0.09],
    NA: [0.1, 0.2],
    OC: [0.1, 0.2],
    LA: [0.03, 0.08],
    SA: [0.03, 0.08],
    AF: [0.03, 0.08],
  },
  coach: {
    WE: [0.07, 0.14],
    EE: [0.03, 0.06],
    EA: [0.04, 0.09],
    SEA: [0.015, 0.035],
    ME: [0.03, 0.06],
    NA: [0.07, 0.14],
    OC: [0.07, 0.14],
    LA: [0.03, 0.06],
    SA: [0.015, 0.035],
    AF: [0.02, 0.05],
  },
  drive: {
    WE: [0.06, 0.12],
    EE: [0.05, 0.1],
    EA: [0.05, 0.1],
    SEA: [0.04, 0.08],
    ME: [0.04, 0.08],
    NA: [0.05, 0.1],
    OC: [0.05, 0.1],
    LA: [0.04, 0.08],
    SA: [0.04, 0.08],
    AF: [0.04, 0.08],
  },
  ferry: {
    WE: [0.04, 0.12],
    EE: [0.03, 0.08],
    EA: [0.03, 0.08],
    SEA: [0.02, 0.06],
    ME: [0.03, 0.07],
    NA: [0.04, 0.1],
    OC: [0.04, 0.1],
    LA: [0.02, 0.06],
    SA: [0.02, 0.06],
    AF: [0.02, 0.06],
  },
  flight: {
    WE: [0, 0],
    EE: [0, 0],
    EA: [0, 0],
    SEA: [0, 0],
    ME: [0, 0],
    NA: [0, 0],
    OC: [0, 0],
    LA: [0, 0],
    SA: [0, 0],
    AF: [0, 0],
  },
};

export const MIN_FARE_USD: Record<TransportMode, number> = {
  train: 1,
  coach: 1,
  drive: 2,
  ferry: 1,
  flight: 0,
};
