import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearTransitousCache,
  fetchTransitousLeg,
} from "@/lib/transport/providers/transitous";
import type { IntercityLegInput } from "@/lib/transport/types";

const input: IntercityLegInput = {
  from: "Paris",
  to: "Lyon",
  fromCoords: { lat: 48.8566, lng: 2.3522 },
  toCoords: { lat: 45.764, lng: 4.8357 },
  region: "WE",
  date: "2026-12-16",
};

function okResponse() {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      itineraries: [
        {
          duration: 7_200,
          transfers: 1,
          legs: [
            { mode: "WALK" },
            { mode: "HIGHSPEED_RAIL", agencyName: "SNCF" },
            { mode: "WALK" },
          ],
        },
      ],
    }),
  };
}

beforeEach(() => {
  clearTransitousCache();
  vi.stubEnv("TRANSITOUS_ENABLED", "true");
  vi.stubEnv("TRANSIT_USER_AGENT", "WanderWise-test/1.0");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Transitous provider", () => {
  it("parses the best itinerary and sends an identifying user agent", async () => {
    const fetchMock = vi.fn(async () => okResponse());
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchTransitousLeg(input);
    expect(result).toMatchObject({
      durationMinutes: 120,
      transfers: 1,
      mode: "train",
      operators: ["SNCF"],
    });

    const [url, options] = fetchMock.mock.calls[0] as unknown as [URL, RequestInit];
    expect(String(url)).toContain("api.transitous.org/api/v1/plan");
    expect(String(url)).toContain("fromPlace=48.8566%2C2.3522");
    expect(String(url)).toContain("toPlace=45.764%2C4.8357");
    expect(String(url)).toContain("time=2026-12-16T09");
    expect(String(url)).toContain("numItineraries=3");
    expect((options.headers as Record<string, string>)["User-Agent"]).toContain("WanderWise");
  });

  it("does not retry a 4xx", async () => {
    const fetchMock = vi.fn(async () => ({ ok: false, status: 429, json: async () => ({}) }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchTransitousLeg(input)).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries once on a 5xx", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({}) })
      .mockResolvedValueOnce(okResponse());
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchTransitousLeg({ ...input, date: "2026-12-17" });
    expect(result?.mode).toBe("train");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("caches a result for the next request", async () => {
    const fetchMock = vi.fn(async () => okResponse());
    vi.stubGlobal("fetch", fetchMock);

    await fetchTransitousLeg(input);
    await fetchTransitousLeg(input);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("stays off when disabled", async () => {
    vi.stubEnv("TRANSITOUS_ENABLED", "false");
    const fetchMock = vi.fn(async () => okResponse());
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchTransitousLeg(input)).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
