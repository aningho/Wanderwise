import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/currency/rates", () => ({
  getRateToInr: vi.fn(async () => ({
    currency: "EUR",
    rate: 100,
    source: "static",
    asOf: "2026-12-13",
  })),
}));

import { fetchDbFare } from "@/lib/transport/providers/db-rest";
import type { IntercityLegInput } from "@/lib/transport/types";

const berlinMunich: IntercityLegInput = {
  from: "Berlin",
  to: "Munich",
  fromCoords: { lat: 52.52, lng: 13.405 },
  toCoords: { lat: 48.1351, lng: 11.582 },
  fromCountryIso2: "DE",
  toCountryIso2: "DE",
};

beforeEach(() => {
  vi.stubEnv("TRANSPORT_DB_PRICES", "true");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("DB price adapter", () => {
  it("resolves stations and returns a found fare converted to INR", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => [{ id: "8011160", type: "station" }],
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => [{ id: "8000261", type: "station" }],
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          journeys: [{ price: { amount: 39.9, currency: "EUR" } }],
        }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const fare = await fetchDbFare(berlinMunich);
    expect(fare).toMatchObject({
      minInr: 3_990,
      maxInr: 3_990,
      currency: "EUR",
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(String((fetchMock.mock.calls[2] as unknown[])[0])).toContain("/journeys?");
  });

  it("does not run outside Germany", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      fetchDbFare({ ...berlinMunich, fromCountryIso2: "FR" }),
    ).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("stays off when the adapter is disabled", async () => {
    vi.stubEnv("TRANSPORT_DB_PRICES", "false");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchDbFare(berlinMunich)).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not retry a 4xx", async () => {
    const fetchMock = vi.fn(async () => ({ ok: false, status: 400, json: async () => ({}) }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchDbFare(berlinMunich)).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
