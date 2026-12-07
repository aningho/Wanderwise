import { ESTIMATE_DETOUR_FACTOR, ESTIMATE_ROAD_KMH, type RoutingConfig } from "@/lib/routing/config";
import { haversineKm } from "@/lib/routing/geo";
import type { LatLng, RoutingSource, StoredMatrix, TravelMatrix } from "@/lib/routing/types";

export type MatrixBuildInput = {
  ids: string[];
  coordinates: LatLng[];
  seconds: (number | null)[][] | null;
  config: RoutingConfig;
};

function hopMinutes(rawMinutes: number, config: RoutingConfig): number {
  return Math.ceil(rawMinutes * config.timeFactor) + config.hopBufferMin;
}

export function estimateMinutes(a: LatLng, b: LatLng, config: RoutingConfig): number {
  const raw = (haversineKm(a, b) * ESTIMATE_DETOUR_FACTOR * 60) / ESTIMATE_ROAD_KMH;
  return hopMinutes(raw, config);
}

function isUsableMatrix(seconds: (number | null)[][] | null, size: number): boolean {
  if (!seconds || seconds.length !== size) return false;
  return seconds.every((row) => Array.isArray(row) && row.length === size);
}

export function estimateMatrix(input: {
  ids: string[];
  coordinates: LatLng[];
  config: RoutingConfig;
}): TravelMatrix {
  const size = input.ids.length;
  const t = new Float32Array(size * size);
  for (let i = 0; i < size; i += 1) {
    for (let j = 0; j < size; j += 1) {
      t[i * size + j] = i === j ? 0 : estimateMinutes(input.coordinates[i], input.coordinates[j], input.config);
    }
  }
  return {
    ids: [...input.ids],
    size,
    t,
    s: symmetrize(t, size),
    source: "estimate",
    estimatedCells: size * size,
    timeFactor: input.config.timeFactor,
  };
}

function symmetrize(t: Float32Array, size: number): Float32Array {
  const s = new Float32Array(size * size);
  for (let i = 0; i < size; i += 1) {
    for (let j = i; j < size; j += 1) {
      const value = i === j ? 0 : (t[i * size + j] + t[j * size + i]) / 2;
      s[i * size + j] = value;
      s[j * size + i] = value;
    }
  }
  return s;
}

export function buildTravelMatrix(input: MatrixBuildInput): TravelMatrix {
  const size = input.ids.length;
  if (size === 0) {
    return {
      ids: [],
      size: 0,
      t: new Float32Array(0),
      s: new Float32Array(0),
      source: "estimate",
      estimatedCells: 0,
      timeFactor: input.config.timeFactor,
    };
  }

  if (!isUsableMatrix(input.seconds, size)) {
    return estimateMatrix({ ids: input.ids, coordinates: input.coordinates, config: input.config });
  }

  const seconds = input.seconds as (number | null)[][];
  const t = new Float32Array(size * size);
  let estimatedCells = 0;

  for (let i = 0; i < size; i += 1) {
    for (let j = 0; j < size; j += 1) {
      if (i === j) {
        t[i * size + j] = 0;
        continue;
      }
      const cell = seconds[i]?.[j];
      if (typeof cell === "number" && Number.isFinite(cell) && cell >= 0) {
        t[i * size + j] = hopMinutes(cell / 60, input.config);
      } else {
        t[i * size + j] = estimateMinutes(input.coordinates[i], input.coordinates[j], input.config);
        estimatedCells += 1;
      }
    }
  }

  const source: RoutingSource =
    estimatedCells === 0 ? "osrm" : estimatedCells >= size * (size - 1) ? "estimate" : "mixed";

  return {
    ids: [...input.ids],
    size,
    t,
    s: symmetrize(t, size),
    source,
    estimatedCells,
    timeFactor: input.config.timeFactor,
  };
}

export function matrixFromStored(input: {
  stored: StoredMatrix;
  source: RoutingSource;
  timeFactor: number;
}): TravelMatrix {
  const ids = [...input.stored.ids];
  const size = ids.length;
  const t = new Float32Array(size * size);
  for (let i = 0; i < size; i += 1) {
    for (let j = 0; j < size; j += 1) {
      const value = input.stored.minutes[i]?.[j];
      t[i * size + j] = i === j ? 0 : Number.isFinite(value) ? Math.max(0, value as number) : 0;
    }
  }
  return {
    ids,
    size,
    t,
    s: symmetrize(t, size),
    source: input.source,
    estimatedCells: 0,
    timeFactor: input.timeFactor,
  };
}

export function storedMatrixFrom(matrix: TravelMatrix): StoredMatrix {
  const minutes: number[][] = [];
  for (let i = 0; i < matrix.size; i += 1) {
    const row: number[] = [];
    for (let j = 0; j < matrix.size; j += 1) {
      row.push(Math.round(matrix.t[i * matrix.size + j]));
    }
    minutes.push(row);
  }
  return { ids: [...matrix.ids], minutes };
}

export function matrixCell(matrix: TravelMatrix, from: number, to: number): number {
  return matrix.t[from * matrix.size + to];
}

export function planMatrixFrom(stored: StoredMatrix, source: RoutingSource, timeFactor: number): TravelMatrix | null {
  if (!stored.ids.length) return null;
  return matrixFromStored({ stored, source, timeFactor });
}

export function symmetricCell(matrix: TravelMatrix, from: number, to: number): number {
  return matrix.s[from * matrix.size + to];
}

export function indexForId(matrix: TravelMatrix, id: string): number {
  return matrix.ids.indexOf(id);
}

export function sliceMatrix(matrix: TravelMatrix, keep: number[]): TravelMatrix {
  const size = keep.length;
  const t = new Float32Array(size * size);
  const s = new Float32Array(size * size);
  for (let i = 0; i < size; i += 1) {
    for (let j = 0; j < size; j += 1) {
      t[i * size + j] = matrix.t[keep[i] * matrix.size + keep[j]];
      s[i * size + j] = matrix.s[keep[i] * matrix.size + keep[j]];
    }
  }
  return {
    ids: keep.map((index) => matrix.ids[index]),
    size,
    t,
    s,
    source: matrix.source,
    estimatedCells: 0,
    timeFactor: matrix.timeFactor,
  };
}
