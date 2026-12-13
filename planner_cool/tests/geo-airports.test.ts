import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  AIRPORTS,
  airportByIata,
  distanceKm,
  findAirportsByCity,
  homeAirportFromText,
  isInternationalCapable,
  nearestAirport,
} from "@/lib/geo/airports";
import { countryByIso2, regionForCountry } from "@/lib/geo/countries";
import { clearGeocodeCache, geocodeCity } from "@/lib/geo/geocode";

beforeEach(() => {
  clearGeocodeCache();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("airports data", () => {
  it("contains the expected Indian hubs", () => {
    expect(airportByIata("BOM")?.municipality).toContain("Mumbai");
    expect(airportByIata("DEL")?.municipality).toContain("Delhi");
    expect(airportByIata("CDG")?.country).toBe("FR");
    expect(AIRPORTS.length).toBeGreaterThan(2_000);
  });

  it("finds airports by city and prefers large airports", () => {
    const mumbai = findAirportsByCity("Mumbai");
    expect(mumbai[0]?.iata).toBe("BOM");
    expect(findAirportsByCity("Paris", "FR").some((airport) => airport.iata === "CDG")).toBe(true);
    expect(findAirportsByCity("Mumbai", "FR")).toHaveLength(0);
  });

  it("computes haversine distance", () => {
    const mumbai = { lat: 19.0896, lng: 72.8656 };
    const paris = { lat: 49.0097, lng: 2.5479 };
    expect(distanceKm(mumbai, paris)).toBeGreaterThan(6_900);
    expect(distanceKm(mumbai, paris)).toBeLessThan(7_100);
    expect(distanceKm(mumbai, mumbai)).toBeCloseTo(0, 5);
  });

  it("finds the nearest airport within the radius", () => {
    const nearParis = nearestAirport(49.0097, 2.5479, { maxKm: 20 });
    expect(nearParis?.iata).toBe("CDG");
    expect(["CDG", "ORY"]).toContain(nearestAirport(48.8566, 2.3522, { maxKm: 60 })?.iata);
    expect(nearestAirport(0, 0, { maxKm: 10 })).toBeNull();
  });

  it("resolves home airports from free text", () => {
    expect(homeAirportFromText("Mumbai")?.iata).toBe("BOM");
    expect(homeAirportFromText("Delhi")?.iata).toBe("DEL");
    expect(homeAirportFromText("New Delhi, India")?.iata).toBe("DEL");
    expect(homeAirportFromText("Atlantis")).toBeNull();
    expect(homeAirportFromText("")).toBeNull();
  });

  it("treats large airports as international and medium ones only without a large hub", () => {
    const large = airportByIata("BOM");
    const mediumInFrance = { ...(airportByIata("CDG") as NonNullable<typeof large>), type: "medium_airport" as const };
    const mediumInUnserved = { ...mediumInFrance, country: "XX" };
    expect(large && isInternationalCapable(large)).toBe(true);
    expect(isInternationalCapable(mediumInFrance)).toBe(false);
    expect(isInternationalCapable(mediumInUnserved)).toBe(true);
  });

  it("adds regions to countries", () => {
    expect(countryByIso2("IN")?.region).toBe("SA");
    expect(countryByIso2("FR")?.region).toBe("WE");
    expect(countryByIso2("TH")?.region).toBe("SEA");
    expect(regionForCountry("unknown")).toBe("WE");
  });
});

describe("geocodeCity", () => {
  it("resolves an airport city without a network call", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const result = await geocodeCity("Mumbai", "IN");
    expect(result).toMatchObject({ countryIso2: "IN" });
    expect(result?.lat).toBeCloseTo(19.09, 1);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("falls back to Open-Meteo for an airport-less city", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          results: [
            { name: "Xyzzyville", latitude: 52.5, longitude: 13.4, country_code: "DE" },
          ],
        }),
      })),
    );

    const result = await geocodeCity("Xyzzyville", "DE");
    expect(result).toEqual({
      name: "Xyzzyville",
      lat: 52.5,
      lng: 13.4,
      countryIso2: "DE",
    });
  });

  it("retries once after a network failure", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          results: [{ name: "Qqqville", latitude: 1, longitude: 2, country_code: "FR" }],
        }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const result = await geocodeCity("Qqqville", "FR");
    expect(result?.name).toBe("Qqqville");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("caches both hits and misses for seven days", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ results: [] }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await geocodeCity("Nowhereatall")).toBeNull();
    expect(await geocodeCity("Nowhereatall")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns null on a non-retryable error", async () => {
    const fetchMock = vi.fn(async () => ({ ok: false, status: 400, json: async () => ({}) }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await geocodeCity("Anothernowhere")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
