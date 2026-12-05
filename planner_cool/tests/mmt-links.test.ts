import { describe, expect, it } from "vitest";

import {
  MMT_HOTELS_HOME,
  buildHotelUrl,
  buildListingUrl,
  computeNights,
  computeStayDates,
  encodeGuests,
  formatMmtDate,
  isSafeMmtUrl,
  learnCityCodeFromUrl,
  parseMmtHotelUrl,
  resolveCityCode,
} from "@/lib/hotels/mmt-links";

describe("formatMmtDate", () => {
  it("formats YYYY-MM-DD as MMDDYYYY", () => {
    expect(formatMmtDate("2026-12-20")).toBe("12202026");
    expect(formatMmtDate("2027-01-05")).toBe("01052027");
  });

  it("accepts an ISO datetime and a Date", () => {
    expect(formatMmtDate("2026-12-20T08:30:00.000Z")).toBe("12202026");
    expect(formatMmtDate(new Date(Date.UTC(2026, 11, 20)))).toBe("12202026");
  });

  it("returns null for missing or invalid input", () => {
    expect(formatMmtDate(null)).toBeNull();
    expect(formatMmtDate("")).toBeNull();
    expect(formatMmtDate("20-12-2026")).toBeNull();
  });
});

describe("computeNights", () => {
  it("is days minus one, minimum one", () => {
    expect(computeNights({ days: 4, startDate: "2026-12-20" }).nights).toBe(3);
    expect(computeNights({ days: 1, startDate: "2026-12-20" }).nights).toBe(1);
    expect(computeNights({ days: 2, startDate: "2026-12-20" }).nights).toBe(1);
  });

  it("derives a checkout date", () => {
    const stay = computeNights({ days: 4, startDate: "2026-12-20" });
    expect(stay.checkin).toBe("2026-12-20");
    expect(stay.checkout).toBe("2026-12-23");
    expect(stay.assumed).toBe(false);
  });

  it("flags an assumption when no start date is given", () => {
    const stay = computeStayDates({ days: 3 });
    expect(stay.assumed).toBe(true);
    expect(stay.assumption).toMatch(/No dates were given/i);
    expect(stay.nights).toBe(2);
  });
});

describe("encodeGuests", () => {
  it("one room of two adults", () => {
    expect(encodeGuests(2)).toEqual({ roomStayQualifier: "2e0e", rsc: "1e2e0e" });
  });

  it("three adults uses two rooms", () => {
    expect(encodeGuests(3)).toEqual({
      roomStayQualifier: "2e0e1e0e",
      rsc: "2e3e0e",
    });
  });

  it("five adults uses three rooms and still totals correctly", () => {
    const guests = encodeGuests(5);
    expect(guests.rsc).toBe("3e5e0e");
    expect(guests.roomStayQualifier).toBe("2e0e2e0e1e0e");
  });

  it("never returns zero adults", () => {
    expect(encodeGuests(undefined)).toEqual({ roomStayQualifier: "2e0e", rsc: "1e2e0e" });
  });
});

describe("resolveCityCode", () => {
  it("knows the verified codes, including Goa as CTGOI", () => {
    expect(resolveCityCode("Goa")).toBe("CTGOI");
    expect(resolveCityCode("Dubai")).toBe("CTDUB");
    expect(resolveCityCode("Shimla")).toBe("CTSLV");
    expect(resolveCityCode("Sonmarg")).toBe("CTXSQ");
  });

  it("normalises case and a trailing country name", () => {
    expect(resolveCityCode("  goa, india ")).toBe("CTGOI");
  });

  it("returns null for an unknown city instead of guessing", () => {
    expect(resolveCityCode("Somewhereville")).toBeNull();
    expect(resolveCityCode("")).toBeNull();
  });

  it("learns a code from a real MakeMyTrip URL", () => {
    // A URL as Tavily might return it for a search result.
    const learned = learnCityCodeFromUrl(
      "https://www.makemytrip.com/hotels/hotel-listing/?city=CTMBI&locusId=CTMBI&searchText=Mumbai",
      "Mumbai",
    );
    expect(learned).toBe("CTMBI");
    expect(resolveCityCode("Mumbai")).toBe("CTMBI");
  });

  it("ignores unsafe URLs when learning", () => {
    expect(learnCityCodeFromUrl("http://evil.example/?city=CTBAD", "Evilton")).toBeNull();
    expect(resolveCityCode("Evilton")).toBeNull();
  });
});

describe("buildListingUrl", () => {
  it("builds the verified listing pattern", () => {
    const url = buildListingUrl({
      cityName: "Goa",
      checkin: "2026-12-20",
      checkout: "2026-12-22",
      travellers: 2,
    });
    expect(url.startsWith("https://www.makemytrip.com/hotels/hotel-listing/?")).toBe(true);

    const params = new URL(url).searchParams;
    expect(params.get("checkin")).toBe("12202026");
    expect(params.get("checkout")).toBe("12222026");
    expect(params.get("city")).toBe("CTGOI");
    expect(params.get("locusId")).toBe("CTGOI");
    expect(params.get("country")).toBe("IN");
    expect(params.get("roomStayQualifier")).toBe("2e0e");
    expect(params.get("rsc")).toBe("1e2e0e");
    expect(params.get("searchText")).toBe("Goa");
  });

  it("falls back to the plain hotels page for an unknown city", () => {
    const url = buildListingUrl({
      cityName: "Somewhereville",
      checkin: "2026-12-20",
      checkout: "2026-12-22",
    });
    expect(url).toBe(MMT_HOTELS_HOME);
  });
});

describe("buildHotelUrl", () => {
  const base = {
    cityName: "Goa",
    checkin: "2026-12-20",
    checkout: "2026-12-22",
    travellers: 2,
  };

  it("uses a hotel-details URL when the id is known", () => {
    const result = buildHotelUrl({ ...base, hotelId: "201801231234567" });
    expect(result.kind).toBe("hotel");
    expect(result.url).toContain("/hotels/hotel-details/?");
    expect(result.url).toContain("hotelId=201801231234567");
    expect(result.url).toContain("city=CTGOI");
  });

  it("falls back to a real SEO page, unchanged", () => {
    const seoUrl = "https://www.makemytrip.com/hotels/zytel-goa-details-goa.html";
    const result = buildHotelUrl({ ...base, seoUrl });
    expect(result).toEqual({ url: seoUrl, kind: "hotel" });
  });

  it("falls back to the city listing as a search link", () => {
    const result = buildHotelUrl(base);
    expect(result.kind).toBe("search");
    expect(result.url).toContain("/hotels/hotel-listing/");
  });

  it("rejects an unsafe SEO page and uses the search link", () => {
    const result = buildHotelUrl({ ...base, seoUrl: "https://evil.example/hotel.html" });
    expect(result.kind).toBe("search");
  });

  it("ignores a malformed hotel id", () => {
    const result = buildHotelUrl({ ...base, hotelId: "<script>" });
    expect(result.kind).toBe("search");
  });
});

describe("isSafeMmtUrl", () => {
  it("allows only https makemytrip.com links", () => {
    expect(isSafeMmtUrl("https://www.makemytrip.com/hotels/")).toBe(true);
    expect(isSafeMmtUrl("https://makemytrip.com/hotels/")).toBe(true);
  });

  it("rejects other hosts, http and javascript links", () => {
    expect(isSafeMmtUrl("https://evil.example/makemytrip.com")).toBe(false);
    expect(isSafeMmtUrl("http://www.makemytrip.com/hotels/")).toBe(false);
    expect(isSafeMmtUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeMmtUrl("https://makemytrip.com.evil.example/")).toBe(false);
    expect(isSafeMmtUrl(null)).toBe(false);
  });
});

describe("parseMmtHotelUrl", () => {
  it("extracts a hotel id", () => {
    expect(
      parseMmtHotelUrl(
        "https://www.makemytrip.com/hotels/hotel-details/?hotelId=201801231234567&city=CTGOI",
      ),
    ).toEqual({ hotelId: "201801231234567", seoUrl: null });
  });

  it("keeps a real SEO page", () => {
    expect(
      parseMmtHotelUrl("https://www.makemytrip.com/hotels/zytel-goa-details-goa.html").seoUrl,
    ).toBe("https://www.makemytrip.com/hotels/zytel-goa-details-goa.html");
  });

  it("returns nothing for non-MMT and listing URLs", () => {
    expect(parseMmtHotelUrl("https://evil.example/hotels/x-details-goa.html").hotelId).toBeNull();
    expect(
      parseMmtHotelUrl("https://www.makemytrip.com/hotels/hotel-listing/?city=CTGOI"),
    ).toEqual({ hotelId: null, seoUrl: null });
  });
});
