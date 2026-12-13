import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

import {
  countryByIso2,
  findCountry,
  resolveCountriesForStops,
  resolveDestinationCountry,
} from "@/lib/geo/countries";
import {
  clearRateCache,
  convertToInr,
  formatLocalAndInr,
  getRateToInr,
  roundInr,
} from "@/lib/currency/rates";

beforeEach(() => {
  clearRateCache();
  vi.stubEnv("HOME_COUNTRY", "IN");
  vi.stubEnv("HOME_CURRENCY", "INR");
  vi.stubEnv("CURRENCY_CACHE_SECONDS", "43200");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("country resolution", () => {
  it("uses an explicit country first", () => {
    const result = resolveDestinationCountry({
      destination: "Somewhere",
      country: "Thailand",
    });
    expect(result.iso2).toBe("TH");
    expect(result.currency).toBe("THB");
    expect(result.confidence).toBe("explicit");
    expect(result.isForeign).toBe(true);
  });

  it("matches well-known cities", () => {
    expect(resolveDestinationCountry({ destination: "Singapore" })).toMatchObject({
      iso2: "SG",
      currency: "SGD",
      confidence: "city",
      isForeign: true,
    });
    expect(resolveDestinationCountry({ destination: "Bangkok" }).iso2).toBe("TH");
    expect(resolveDestinationCountry({ destination: "Dubai" }).iso2).toBe("AE");
    expect(resolveDestinationCountry({ destination: "Paris" }).iso2).toBe("FR");
  });

  it("keeps an Indian city domestic", () => {
    const result = resolveDestinationCountry({ destination: "Jaipur" });
    expect(result.iso2).toBe("IN");
    expect(result.isForeign).toBe(false);
  });

  it("falls back to the most common address country", () => {
    const result = resolveDestinationCountry({
      destination: "Marina Bay",
      addresses: [
        "1 Fullerton Road, Singapore",
        "10 Bayfront Avenue, Singapore",
        "25 Dempsey Road, Malaysia",
      ],
    });
    expect(result.iso2).toBe("SG");
    expect(result.confidence).toBe("address");
  });

  it("returns unknown when nothing matches", () => {
    const result = resolveDestinationCountry({ destination: "Atlantis" });
    expect(result.iso2).toBeNull();
    expect(result.isForeign).toBe(false);
    expect(result.confidence).toBe("unknown");
  });

  it("resolves multi-country stops independently", () => {
    expect(resolveDestinationCountry({ destination: "Singapore" }).currency).toBe("SGD");
    expect(resolveDestinationCountry({ destination: "Bangkok" }).currency).toBe("THB");
    expect(findCountry("Republic of Singapore")?.iso2).toBe("SG");
    expect(countryByIso2("JP")?.currency).toBe("JPY");
    const stops = resolveCountriesForStops([
      { name: "Singapore" },
      { name: "Bangkok" },
      { name: "Jaipur" },
    ]);
    expect(stops.map((stop) => stop.currency)).toEqual(["SGD", "THB", "INR"]);
  });
});

describe("currency conversion", () => {
  it("uses a live rate", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ date: "2026-12-13", base: "SGD", quote: "INR", rate: 71.37 }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const info = await getRateToInr("SGD");
    expect(info).toMatchObject({ source: "live", asOf: "2026-12-13", rate: 71.37 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("falls back to the static table when live fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 503, json: async () => ({}) }),
    );

    const info = await getRateToInr("SGD");
    expect(info?.source).toBe("static");
    expect(info?.rate).toBeGreaterThan(0);
    expect(info?.asOf).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("returns null for an unsupported currency", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 404, json: async () => ({}) }),
    );
    const info = await getRateToInr("ZZZ");
    expect(info).toBeNull();
  });

  it("caches a rate", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ date: "2026-12-13", rate: 2.72 }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await getRateToInr("THB");
    await getRateToInr("THB");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("converts and formats local plus INR", async () => {
    const info = { currency: "SGD", rate: 71.37, source: "live" as const, asOf: "2026-12-13" };
    expect(roundInr(1170.5)).toBe(1170);
    expect(convertToInr(12, info)).toBe(860);
    const formatted = formatLocalAndInr(12, "SGD", info);
    expect(formatted.local).toContain("S$");
    expect(formatted.inr).toContain("₹");
    expect(convertToInr(0, info)).toBe(0);
    expect(convertToInr(10, null)).toBeNull();
  });
});
