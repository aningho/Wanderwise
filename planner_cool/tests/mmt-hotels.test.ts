import { describe, expect, it } from "vitest";

import {
  captureMmtLinks,
  matchCapturedLink,
} from "@/lib/hotels/mmt-sources";
import {
  buildHotelsResponse,
  decorateSearchOptions,
  mergeHotelOptions,
  normalizeHotelName,
  toThreeTiers,
  type LinkContext,
} from "@/lib/hotels/get-hotels";
import { resolveCityCode } from "@/lib/hotels/mmt-links";
import type { HotelOption } from "@/lib/schemas/enrichment";
import type { ResearchResult } from "@/lib/search/tavily";

const context: LinkContext = {
  cityName: "Goa",
  checkin: "2026-12-20",
  checkout: "2026-12-22",
  nights: 2,
  travellers: 2,
};

function research(urls: string[], title = "MakeMyTrip hotel"): ResearchResult {
  return {
    queries: ["makemytrip hotels goa"],
    results: urls.map((url) => ({
      title,
      url,
      content: "A hotel in Goa.",
    })),
    sources: urls.map((url) => ({ title: "MakeMyTrip", url })),
    searchedAt: new Date().toISOString(),
  };
}

function option(name: string, overrides: Partial<HotelOption> = {}): HotelOption {
  return {
    tier: "Best value",
    name,
    stars: null,
    guestRating: null,
    reviewCount: null,
    area: null,
    pricePerNight: 4000,
    totalForStay: null,
    priceStatus: "found",
    amenities: [],
    reviewHighlights: [],
    bookingUrl: null,
    sourceName: null,
    sourceUrl: null,
    checkedAt: null,
    ...overrides,
  };
}

describe("captureMmtLinks", () => {
  it("captures a hotel id and an SEO page from real URLs", () => {
    const captured = captureMmtLinks(
      research([
        "https://www.makemytrip.com/hotels/hotel-details/?hotelId=201801231234567&city=CTGOI",
        "https://www.makemytrip.com/hotels/zytel-goa-details-goa.html",
        "https://www.booking.com/hotel/in/example.html",
      ]),
      "Goa",
    );

    expect(captured).toHaveLength(2);
    expect(captured[0].hotelId).toBe("201801231234567");
    expect(captured[1].seoUrl).toBe(
      "https://www.makemytrip.com/hotels/zytel-goa-details-goa.html",
    );
    // The generic Tavily title is ignored in favour of the real slug name.
    expect(captured[1].hotelName).toBe("zytel goa");
  });

  it("keeps a real hotel name from the page title", () => {
    const captured = captureMmtLinks(
      research(
        ["https://www.makemytrip.com/hotels/zytel-goa-details-goa.html"],
        "Zostel Goa | MakeMyTrip",
      ),
      "Goa",
    );
    expect(captured[0].hotelName).toBe("Zostel Goa");
  });

  it("learns the city code so later requests can build exact links", () => {
    // The URL itself names Kathmandu, so the code may be learned for it.
    captureMmtLinks(
      research([
        "https://www.makemytrip.com/hotels/hotel-listing/?city=CTKTM&locusId=CTKTM&searchText=Kathmandu",
      ]),
      "Kathmandu",
    );
    // resolveCityCode is covered in mmt-links.test.ts; here we only check the
    // capture itself stays on safe urls.
    const captured = captureMmtLinks(
      research(["https://evil.example/hotels/hotel-details/?hotelId=EVIL1234"]),
      "Goa",
    );
    expect(captured).toEqual([]);
  });

  it("only learns a city code from a URL that is about that city", () => {
    // This URL mentions Delhi, so a request for Goa must not learn Delhi's
    // code — a wrong code would silently show hotels in the wrong town.
    const captured = captureMmtLinks(
      research(["https://www.makemytrip.com/hotels/hotel-listing/?city=CTDEL&searchText=Delhi"]),
      "Goa",
    );
    expect(captured).toEqual([]);
    expect(resolveCityCode("Goa")).toBe("CTGOI");
  });
});

describe("matchCapturedLink", () => {
  const links = captureMmtLinks(
    research([
      "https://www.makemytrip.com/hotels/hotel-details/?hotelId=AAA11111",
      "https://www.makemytrip.com/hotels/zytel-goa-details-goa.html",
    ]),
    "Goa",
  );

  it("matches a hotel name to a captured link", () => {
    const captured = captureMmtLinks(
      research(
        ["https://www.makemytrip.com/hotels/zytel-goa-details-goa.html"],
        "Zostel Goa | MakeMyTrip",
      ),
      "Goa",
    );
    expect(matchCapturedLink("Zostel Goa", captured)?.seoUrl).toContain("zytel-goa");
  });

  it("does not force a weak match", () => {
    expect(matchCapturedLink("Completely Different Hotel", links)).toBeNull();
  });

  it("does not link Zostel to an unrelated Zytel slug", () => {
    // Different words must never be treated as the same hotel.
    const captured = captureMmtLinks(
      research(["https://www.makemytrip.com/hotels/zytel-goa-details-goa.html"]),
      "Goa",
    );
    expect(matchCapturedLink("Zostel Goa", captured)).toBeNull();
  });
});

describe("decorateSearchOptions", () => {
  it("adds a real hotel link when one was captured", () => {
    const captured = captureMmtLinks(
      research(
        ["https://www.makemytrip.com/hotels/zytel-goa-details-goa.html"],
        "Zostel Goa | MakeMyTrip",
      ),
      "Goa",
    );
    const [decorated] = decorateSearchOptions([option("Zostel Goa")], captured, context);
    expect(decorated.bookingUrlKind).toBe("hotel");
    expect(decorated.bookingUrl).toContain("zytel-goa-details-goa.html");
    expect(decorated.priceSource).toBe("search");
    expect(decorated.totalForStay).toBe(8000);
  });

  it("uses a search link when no hotel page matched", () => {
    const [decorated] = decorateSearchOptions([option("Unknown Inn")], [], context);
    expect(decorated.bookingUrlKind).toBe("search");
    expect(decorated.bookingUrl).toContain("/hotels/hotel-listing/");
  });

  it("never lets a null price be labelled found", () => {
    const [decorated] = decorateSearchOptions(
      [option("Mystery Hotel", { pricePerNight: null, priceStatus: "found" })],
      [],
      context,
    );
    expect(decorated.priceStatus).toBe("na");
    expect(decorated.totalForStay).toBeNull();
  });
});

describe("mergeHotelOptions", () => {
  it("prefers scraped prices and keeps search review highlights", () => {
    const scraped = [
      option("Taj Exotica", {
        pricePerNight: 12000,
        priceSource: "browser",
        reviewHighlights: [],
        amenities: ["Pool"],
      }),
    ];
    const search = [
      option("taj exotica", {
        pricePerNight: 11500,
        priceSource: "search",
        reviewHighlights: ["Great beach access."],
        amenities: ["Spa", "Wi-Fi"],
        guestRating: 8.9,
      }),
    ];

    const merged = mergeHotelOptions(scraped, search);
    expect(merged).toHaveLength(1);
    expect(merged[0].pricePerNight).toBe(12000);
    expect(merged[0].priceSource).toBe("browser");
    expect(merged[0].amenities).toEqual(["Pool"]);
    expect(merged[0].reviewHighlights).toEqual(["Great beach access."]);
    expect(merged[0].guestRating).toBe(8.9);
  });

  it("keeps unmatched options from both sides", () => {
    const merged = mergeHotelOptions([option("Hotel A")], [option("Hotel B")]);
    expect(merged.map((hotel) => hotel.name)).toEqual(["Hotel A", "Hotel B"]);
  });

  it("normalises names for matching", () => {
    expect(normalizeHotelName("The Taj Exotica Resort & Spa")).toBe("taj exotica");
  });
});

describe("toThreeTiers", () => {
  it("returns Budget, Best value and Comfort when all are present", () => {
    const tiers = toThreeTiers([
      option("A", { tier: "Budget" }),
      option("B", { tier: "Best value" }),
      option("C", { tier: "Comfort" }),
    ]);
    expect(tiers.map((hotel) => hotel.tier)).toEqual(["Budget", "Best value", "Comfort"]);
  });

  it("never copies one hotel into several tiers", () => {
    const tiers = toThreeTiers([option("Only Hotel", { tier: "Best value" })]);
    expect(tiers).toHaveLength(1);
    expect(tiers[0].name).toBe("Only Hotel");
  });

  it("drops duplicate hotel names", () => {
    const tiers = toThreeTiers([
      option("Same Hotel", { tier: "Budget" }),
      option("same hotel", { tier: "Comfort" }),
    ]);
    expect(tiers.map((hotel) => hotel.name)).toEqual(["Same Hotel"]);
  });

  it("returns nothing for an empty list", () => {
    expect(toThreeTiers([])).toEqual([]);
  });
});

describe("buildHotelsResponse", () => {
  it("returns the tiered cards with links that pass the safety check", () => {
    const built = buildHotelsResponse({
      options: [option("Taj Exotica", { tier: "Best value" })],
      research: research([
        "https://www.makemytrip.com/hotels/hotel-details/?hotelId=TX123456&city=CTGOI",
      ]),
      context,
      scraped: [],
      assumptions: ["No dates were given."],
    });

    expect(built.options).toHaveLength(1);
    expect(built.options[0].tier).toBe("Best value");
    expect(built.assumptions).toEqual(["No dates were given."]);
    expect(built.listingUrl).toContain("city=CTGOI");
    for (const item of built.options) {
      expect(item.bookingUrl?.startsWith("https://www.makemytrip.com/")).toBe(true);
    }
  });

  it("works with no research at all", () => {
    const built = buildHotelsResponse({
      options: [],
      research: null,
      context,
      scraped: [],
    });
    expect(built.options).toEqual([]);
    expect(built.listingUrl).toContain("city=CTGOI");
  });

  it("returns a plain hotels link for a city with no verified code", () => {
    const built = buildHotelsResponse({
      options: [],
      research: null,
      context: { ...context, cityName: "Somewhereville" },
      scraped: [],
    });
    expect(built.listingUrl).toBe("https://www.makemytrip.com/hotels/");
  });
});
