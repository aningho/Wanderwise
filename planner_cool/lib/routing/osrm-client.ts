import { routingConfig, type RoutingConfig } from "@/lib/routing/config";
import { buildTravelMatrix, estimateMatrix } from "@/lib/routing/matrix";
import type { LatLng, TravelMatrix } from "@/lib/routing/types";

const MIN_REQUEST_GAP_MS = 1000;

type CacheEntry = { matrix: TravelMatrix; expiresAt: number };

const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<TravelMatrix>>();
let lastRequestAt = 0;
let queue: Promise<unknown> = Promise.resolve();

export function osrmTableUrl(input: {
  baseUrl: string;
  profile: string;
  coordinates: LatLng[];
}): string {
  const path = input.coordinates
    .map((point) => `${point.lng},${point.lat}`)
    .join(";");
  return `${input.baseUrl}/table/v1/${input.profile}/${path}?annotations=duration`;
}

export function cacheKeyFor(ids: string[], profile: string): string {
  return `${profile}:${[...ids].sort().join("|")}`;
}

function waitForSlot(): Promise<void> {
  const turn = queue.then(async () => {
    const since = Date.now() - lastRequestAt;
    if (since < MIN_REQUEST_GAP_MS) {
      await new Promise((resolve) => setTimeout(resolve, MIN_REQUEST_GAP_MS - since));
    }
    lastRequestAt = Date.now();
  });
  queue = turn.catch(() => undefined);
  return turn;
}

function parseDurations(payload: unknown): (number | null)[][] | null {
  if (!payload || typeof payload !== "object") return null;
  const code = (payload as { code?: unknown }).code;
  if (code !== "Ok") return null;
  const durations = (payload as { durations?: unknown }).durations;
  if (!Array.isArray(durations)) return null;
  return durations.map((row) =>
    Array.isArray(row)
      ? row.map((cell) => (typeof cell === "number" && Number.isFinite(cell) ? cell : null))
      : [],
  );
}

export type OsrmOutcome = {
  matrix: TravelMatrix;
  requested: boolean;
  reason: "ok" | "cached" | "coalesced" | "skip" | "error" | "rate_limited";
  elapsedMs: number;
};

type FetchOnce = (url: string, init: RequestInit) => Promise<Response>;

type Attempt = { response: Response | null; failed: boolean };

async function attemptOnce(
  url: string,
  makeInit: () => RequestInit,
  fetchImpl: FetchOnce,
): Promise<Attempt> {
  try {
    return { response: await fetchImpl(url, makeInit()), failed: false };
  } catch {
    return { response: null, failed: true };
  }
}

async function requestWithRetry(
  url: string,
  makeInit: () => RequestInit,
  fetchImpl: FetchOnce,
): Promise<Attempt> {
  const first = await attemptOnce(url, makeInit, fetchImpl);
  const retryable = first.failed || (first.response !== null && first.response.status >= 500);
  if (!retryable) return first;
  return attemptOnce(url, makeInit, fetchImpl);
}

async function fetchMatrix(input: {
  ids: string[];
  coordinates: LatLng[];
  config: RoutingConfig;
  fetchImpl: FetchOnce;
}): Promise<{ seconds: (number | null)[][] | null; reason: OsrmOutcome["reason"] }> {
  const url = osrmTableUrl({
    baseUrl: input.config.osrmBaseUrl,
    profile: input.config.osrmProfile,
    coordinates: input.coordinates,
  });

  await waitForSlot();

  const attempt = await requestWithRetry(
    url,
    () => ({
      method: "GET",
      headers: {
        "User-Agent": input.config.osrmUserAgent,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(input.config.osrmTimeoutMs),
    }),
    input.fetchImpl,
  );

  const response = attempt.response;
  if (!response) return { seconds: null, reason: "error" };
  if (response.status === 429) return { seconds: null, reason: "rate_limited" };
  if (!response.ok) return { seconds: null, reason: "error" };

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    return { seconds: null, reason: "error" };
  }

  const seconds = parseDurations(payload);
  return seconds ? { seconds, reason: "ok" } : { seconds: null, reason: "error" };
}

export async function getTravelMatrix(input: {
  ids: string[];
  coordinates: LatLng[];
  config?: RoutingConfig;
  fetchImpl?: FetchOnce;
  allowNetwork?: boolean;
}): Promise<OsrmOutcome> {
  const startedAt = Date.now();
  const config = input.config ?? routingConfig();
  const fetchImpl = input.fetchImpl ?? ((url: string, init: RequestInit) => fetch(url, init));

  if (input.ids.length <= 1) {
    return {
      matrix: estimateMatrix({ ids: input.ids, coordinates: input.coordinates, config }),
      requested: false,
      reason: "skip",
      elapsedMs: 0,
    };
  }

  if (input.allowNetwork === false) {
    return {
      matrix: estimateMatrix({ ids: input.ids, coordinates: input.coordinates, config }),
      requested: false,
      reason: "error",
      elapsedMs: 0,
    };
  }

  const key = cacheKeyFor(input.ids, config.osrmProfile);
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    const ordered = orderMatrix(cached.matrix, input.ids);
    return { matrix: ordered, requested: false, reason: "cached", elapsedMs: Date.now() - startedAt };
  }

  const existing = inFlight.get(key);
  if (existing) {
    const matrix = await existing;
    return {
      matrix: orderMatrix(matrix, input.ids),
      requested: false,
      reason: "coalesced",
      elapsedMs: Date.now() - startedAt,
    };
  }

  const pending = (async () => {
    const result = await fetchMatrix({ ...input, config, fetchImpl });
    const matrix = result.seconds
      ? buildTravelMatrix({
          ids: input.ids,
          coordinates: input.coordinates,
          seconds: result.seconds,
          config,
        })
      : estimateMatrix({ ids: input.ids, coordinates: input.coordinates, config });

    if (result.reason === "ok" && matrix.source !== "estimate" && config.cacheSeconds > 0) {
      cache.set(key, {
        matrix: orderMatrix(matrix, [...input.ids].sort()),
        expiresAt: Date.now() + config.cacheSeconds * 1000,
      });
    }
    return { matrix, reason: result.reason };
  })();

  inFlight.set(key, pending.then((value) => value.matrix));
  try {
    const produced = await pending;
    return {
      matrix: produced.matrix,
      requested: true,
      reason: produced.matrix.source === "estimate" ? produced.reason : "ok",
      elapsedMs: Date.now() - startedAt,
    };
  } finally {
    inFlight.delete(key);
  }
}

function orderMatrix(matrix: TravelMatrix, ids: string[]): TravelMatrix {
  const sameOrder = ids.every((id, index) => matrix.ids[index] === id);
  if (sameOrder) return matrix;

  const size = ids.length;
  const t = new Float32Array(size * size);
  const s = new Float32Array(size * size);
  const positions = ids.map((id) => matrix.ids.indexOf(id));

  for (let i = 0; i < size; i += 1) {
    for (let j = 0; j < size; j += 1) {
      const source = positions[i];
      const target = positions[j];
      const value = source < 0 || target < 0 ? 0 : matrix.t[source * matrix.size + target];
      t[i * size + j] = value;
      s[i * size + j] = source < 0 || target < 0 ? 0 : matrix.s[source * matrix.size + target];
    }
  }

  return { ...matrix, ids: [...ids], size, t, s };
}

export function resetRoutingCache(): void {
  cache.clear();
  inFlight.clear();
  lastRequestAt = 0;
  queue = Promise.resolve();
}

export function routingCacheSize(): number {
  return cache.size;
}
