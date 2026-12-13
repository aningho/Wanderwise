import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/currency/rates", () => ({
  getRateToInr: vi.fn(async () => ({
    currency: "USD",
    rate: 100,
    source: "static",
    asOf: "2026-12-13",
  })),
}));

vi.mock("@/lib/transport/providers/transitous", () => ({
  fetchTransitousLeg: vi.fn(),
}));

vi.mock("@/lib/transport/providers/db-rest", () => ({
  fetchDbFare: vi.fn(),
}));

import { getIntercityOptions } from "@/lib/transport/orchestrator";
import { fetchTransitousLeg } from "@/lib/transport/providers/transitous";
import { fetchDbFare } from "@/lib/transport/providers/db-rest";
import type { IntercityLegInput } from "@/lib/transport/types";

const parisLyon: IntercityLegInput = {
  from: "Paris",
  to: "Lyon",
  fromCoords: { lat: 48.8566, lng: 2.3522 },
  toCoords: { lat: 45.764, lng: 4.8357 },
  region: "WE",
  fromCountryIso2: "FR",
  toCountryIso2: "FR",
};

const berlinMunich: IntercityLegInput = {
  from: "Berlin",
  to: "Munich",
  fromCoords: { lat: 52.52, lng: 13.405 },
  toCoords: { lat: 48.1351, lng: 11.582 },
  region: "WE",
  fromCountryIso2: "DE",
  toCountryIso2: "DE",
};

beforeEach(() => {
  vi.mocked(fetchTransitousLeg).mockReset();
  vi.mocked(fetchDbFare).mockReset();
  vi.stubEnv("TRANSITOUS_ENABLED", "false");
  vi.stubEnv("TRANSPORT_DB_PRICES", "false");
  vi.stubEnv("INTERCITY_MAX_REQUESTS_PER_PLAN", "6");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("intercity orchestrator", () => {
  it("returns estimator options and a chosen mode with providers off", async () => {
    const result = await getIntercityOptions([parisLyon]);
    expect(result.legs).toHaveLength(1);
    expect(result.legs[0]?.options.length).toBeGreaterThan(0);
    expect(result.legs[0]?.chosenMode).toBe("train");
    expect(result.legs[0]?.options.every((option) => option.source === "estimator")).toBe(true);
    expect(result.requests).toEqual({ transitous: 0, db: 0 });
  });

  it("uses Transitous durations but keeps the estimated fare", async () => {
    vi.stubEnv("TRANSITOUS_ENABLED", "true");
    vi.mocked(fetchTransitousLeg).mockResolvedValue({
      durationMinutes: 95,
      transfers: 0,
      mode: "train",
      operators: ["SNCF"],
      checkedAt: "2026-12-13T10:00:00.000Z",
    });

    const result = await getIntercityOptions([parisLyon]);
    const train = result.legs[0]?.options.find((option) => option.mode === "train");
    expect(train?.durationMinutes).toBe(95);
    expect(train?.source).toBe("transitous");
    expect(train?.fareStatus).toBe("estimate");
    expect(train?.operators).toEqual(["SNCF"]);
    expect(result.requests.transitous).toBe(1);
  });

  it("keeps the estimator when Transitous returns nothing", async () => {
    vi.stubEnv("TRANSITOUS_ENABLED", "true");
    vi.mocked(fetchTransitousLeg).mockResolvedValue(null);

    const result = await getIntercityOptions([parisLyon]);
    expect(result.legs[0]?.options.every((option) => option.source === "estimator")).toBe(true);
  });

  it("respects the per-plan provider cap", async () => {
    vi.stubEnv("TRANSITOUS_ENABLED", "true");
    vi.stubEnv("INTERCITY_MAX_REQUESTS_PER_PLAN", "1");
    vi.mocked(fetchTransitousLeg).mockResolvedValue(null);

    await getIntercityOptions([parisLyon, berlinMunich]);
    expect(fetchTransitousLeg).toHaveBeenCalledTimes(1);
  });

  it("uses a DB fare only for German legs when enabled", async () => {
    vi.stubEnv("TRANSPORT_DB_PRICES", "true");
    vi.mocked(fetchDbFare).mockResolvedValue({
      minInr: 4_500,
      maxInr: 4_500,
      localMin: 45,
      localMax: 45,
      currency: "EUR",
    });

    const result = await getIntercityOptions([berlinMunich]);
    const train = result.legs[0]?.options.find((option) => option.mode === "train");
    expect(train?.fareStatus).toBe("found");
    expect(train?.source).toBe("db");
    expect(train?.fare?.minInr).toBe(4_500);
    expect(result.requests.db).toBe(1);

    vi.mocked(fetchDbFare).mockClear();
    await getIntercityOptions([parisLyon]);
    expect(fetchDbFare).not.toHaveBeenCalled();
  });
});
