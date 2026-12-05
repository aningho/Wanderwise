import { describe, expect, it } from "vitest";

import {
  extractHotelDetails,
  parseRating,
  parseReviews,
  parseStars,
} from "@/lib/hotels/mmt-details";
import { buildHotelUrl, buildListingUrl, parseMmtHotelUrl } from "@/lib/hotels/mmt-links";
import { captureMmtLinks, matchCapturedLink } from "@/lib/hotels/mmt-sources";
import { decorateSearchOptions, prettyHotelName, type LinkContext } from "@/lib/hotels/get-hotels";
import type { HotelOption } from "@/lib/schemas/enrichment";
import type { ResearchResult } from "@/lib/search/tavily";

/**
 * Regression tests for two bugs found in the hotel cards:
 *
 * 1. "Book on MakeMyTrip" opened the MakeMyTrip home/city page instead of the
 *    hotel, because the SEO-page check only allowed hyphens. Real MakeMyTrip
 *    slugs use underscores too ("star_city_hotel-details-goa.html"), so almost
 *    every real hotel page was rejected.
 * 2. Star category and guest rating were usually blank because they were left
 *    to the model, which did not read them out of short snippets.
 */

const context: LinkContext = {
  cityName: "Goa",
  checkin: "2026-12-20",
  checkout: "2026-12-22",
  nights: 2,
  travellers: 2,
};

/** Real MakeMyTrip hotel URLs, exactly as Tavily returns them. */
const REAL_HOTEL_URLS = [
  "https://www.makemytrip.com/hotels/star_city_hotel-details-goa.html",
  "https://www.makemytrip.com/hotels/review-of-hard_rock_hotel_goa_calangute-details-goa.html",
  "https://www.makemytrip.com/hotels/le_meridien_goa_calangute-details-goa.html",
  "https://www.makemytrip.com/hotels/review-of-destino_hotel_goa-details-goa.html",
  "https://www.makemytrip.com/hotels/crystal_goa_rooms_free_wi_fi-details-goa.html",
];

/** Real MakeMyTrip listing pages, which are NOT a single hotel. */
const LISTING_URLS = [
  "https://www.makemytrip.com/hotels/goa-hotels.html",
  "https://www.makemytrip.com/hotels/five_star-hotels-goa.html",
  "https://www.makemytrip.com/hotels/three_star-hotels-goa.html",
  "https://www.makemytrip.com/hotels/hotels-in-north_goa-goa.html",
  "https://www.makemytrip.com/hotels/hotel-listing/?city=CTGOI",
];

describe("parseMmtHotelUrl — real URL shapes", () => {
  it("accepts underscore slugs as real hotel pages", () => {
    for (const url of REAL_HOTEL_URLS) {
      expect(parseMmtHotelUrl(url).seoUrl, url).toBe(url);
    }
  });

  it("still rejects listing pages", () => {
    for (const url of LISTING_URLS) {
      expect(parseMmtHotelUrl(url).seoUrl, url).toBeNull();
    }
  });

  it("prefers a hotelId over a slug", () => {
    const url =
      "https://www.makemytrip.com/hotels/hotel-details/?hotelId=201801231234567&city=CTGOI";
    expect(parseMmtHotelUrl(url)).toEqual({
      hotelId: "201801231234567",
      seoUrl: null,
    });
  });
});

describe("buildHotelUrl — the button must reach the hotel", () => {
  it("returns the hotel page for a real underscore slug", () => {
    const url = "https://www.makemytrip.com/hotels/star_city_hotel-details-goa.html";
    expect(buildHotelUrl({ ...context, seoUrl: url, hotelName: "Star City Hotel" })).toEqual({
      url,
      kind: "hotel",
    });
  });

  it("searches for the hotel name when only a listing is available", () => {
    const result = buildHotelUrl({
      ...context,
      seoUrl: null,
      hotelName: "Star City Hotel",
    });
    expect(result.kind).toBe("search");
    expect(result.url).toContain("/hotels/hotel-listing/");
    // Must not fall back to the MakeMyTrip home page.
    expect(result.url).not.toBe("https://www.makemytrip.com/hotels/");
    const params = new URL(result.url).searchParams;
    expect(params.get("searchText")).toBe("Star City Hotel");
    expect(params.get("city")).toBe("CTGOI");
  });

  it("still uses the city for the date-aware listing when there is no name", () => {
    const result = buildHotelUrl({ ...context });
    expect(new URL(result.url).searchParams.get("searchText")).toBe("Goa");
  });

  it("keeps the date-aware values on a hotel-name search", () => {
    const result = buildHotelUrl({ ...context, hotelName: "Hard Rock Hotel" });
    const params = new URL(result.url).searchParams;
    expect(params.get("checkin")).toBe("12202026");
    expect(params.get("checkout")).toBe("12222026");
    expect(params.get("roomStayQualifier")).toBe("2e0e");
    expect(params.get("rsc")).toBe("1e2e0e");
  });
});

describe("buildListingUrl", () => {
  it("defaults searchText to the city", () => {
    const url = buildListingUrl({
      cityName: "Goa",
      checkin: "2026-12-20",
      checkout: "2026-12-22",
    });
    expect(new URL(url).searchParams.get("searchText")).toBe("Goa");
  });

  it("accepts a hotel name as searchText", () => {
    const url = buildListingUrl({
      cityName: "Goa",
      checkin: "2026-12-20",
      checkout: "2026-12-22",
      searchText: "Taj Exotica Resort",
    });
    expect(new URL(url).searchParams.get("searchText")).toBe("Taj Exotica Resort");
  });
});

describe("star and rating parsing", () => {
  it("reads a hotel's own star category", () => {
    expect(parseStars("3 Star Hotel in Goa")).toBe(3);
    expect(parseStars("5-star property in Candolim")).toBe(5);
    expect(parseStars("2 Star Resort")).toBe(2);
    expect(parseStars("Star category: 4")).toBe(4);
  });

  it("never reads a listing heading as the hotel's own stars", () => {
    expect(parseStars("5 Star Hotels in Goa Book Now")).toBeNull();
    expect(parseStars("3 Star Hotels in Goa Book from Best 686 Hotels")).toBeNull();
  });

  it("reads ratings on both MakeMyTrip scales", () => {
    expect(parseRating("Overall rating is : 4/5")).toEqual({ value: 4, scale: 5 });
    expect(parseRating("stands at 4.57 out of 5")).toEqual({ value: 4.57, scale: 5 });
    expect(parseRating("8.7/10")).toEqual({ value: 8.7, scale: 10 });
    expect(parseRating("4.3Excellent(1008 Ratings)")).toEqual({ value: 4.3, scale: 5 });
  });

  it("rejects an impossible rating", () => {
    expect(parseRating("12/5")).toBeNull();
    expect(parseRating("no rating here")).toBeNull();
  });

  it("reads review counts", () => {
    expect(parseReviews("4.5Excellent(1378 Ratings)")).toBe(1378);
    expect(parseReviews("as reviewed by 7 guests")).toBe(7);
    expect(parseReviews("1,284 reviews")).toBe(1284);
    expect(parseReviews("nothing")).toBeNull();
  });
});

function research(items: { title: string; url: string; content: string }[]): ResearchResult {
  return { queries: [], results: items, sources: [], searchedAt: "" };
}

describe("extractHotelDetails", () => {
  it("fills the rating and review count from a real snippet", () => {
    const details = extractHotelDetails(
      "Star City Hotel",
      research([
        {
          title: "Star City Hotel BOOK Goa Hotel - MakeMyTrip",
          url: "https://www.makemytrip.com/hotels/star_city_hotel-details-goa.html",
          content:
            "The overall rating for Star City Hotel stands at 4.57 out of 5, as reviewed by 7 guests on MakeMyTrip.",
        },
      ]),
    );
    expect(details).toEqual({
      stars: null,
      guestRating: 4.57,
      ratingScale: 5,
      ratingLabel: null,
      reviewCount: 7,
    });
  });

  it("keeps a MakeMyTrip band word when there is no numeric score", () => {
    // Real snippet: "Very Good(139 RATINGS)" with no number at all.
    const details = extractHotelDetails(
      "Crystal Goa Rooms",
      research([
        {
          title: "Crystal Goa Rooms",
          url: "https://www.makemytrip.com/hotels/crystal_goa_rooms-details-goa.html",
          content: "Total (Taxes Extra)₹ 1,971 Very Good(139 RATINGS) 5 minutes walk to Palolem Beach",
        },
      ]),
    );
    expect(details.guestRating).toBeNull();
    expect(details.ratingLabel).toBe("Very Good");
    expect(details.reviewCount).toBe(139);
  });

  it("fills the star category from a real snippet", () => {
    const details = extractHotelDetails(
      "La-Paz Gardens Beacon Hotel",
      research([
        {
          title: "Reviews of La-Paz Gardens Beacon Hotel - MakeMyTrip",
          url: "https://www.makemytrip.com/hotels/review-of-la_paz_gardens_beacon_hotel-details-goa.html",
          content: "You are booking hotel for more than 30 days * 3 Star Hotel in Goa *",
        },
      ]),
    );
    expect(details.stars).toBe(3);
  });

  it("does not attach another hotel's details", () => {
    const details = extractHotelDetails(
      "Completely Different Hotel",
      research([
        {
          title: "Reviews of Hard Rock Hotel Goa Calangute",
          url: "https://www.makemytrip.com/hotels/review-of-hard_rock_hotel_goa_calangute-details-goa.html",
          content: "Overall rating is : 4/5.",
        },
      ]),
    );
    expect(details.guestRating).toBeNull();
    expect(details.stars).toBeNull();
  });

  it("returns nulls when there is no research", () => {
    expect(extractHotelDetails("Any Hotel", null)).toEqual({
      stars: null,
      guestRating: null,
      ratingScale: null,
      ratingLabel: null,
      reviewCount: null,
    });
  });
});

describe("captureMmtLinks — clean hotel names", () => {
  it("strips the 'Reviews of' and 'BOOK Goa Hotel' title noise", () => {
    const links = captureMmtLinks(
      research([
        {
          title: "Reviews of Hard Rock Hotel Goa Calangute - MakeMyTrip",
          url: "https://www.makemytrip.com/hotels/review-of-hard_rock_hotel_goa_calangute-details-goa.html",
          content: "",
        },
        {
          title: "Star City Hotel BOOK Goa Hotel - MakeMyTrip",
          url: "https://www.makemytrip.com/hotels/star_city_hotel-details-goa.html",
          content: "",
        },
      ]),
      "Goa",
    );
    expect(links.map((link) => link.hotelName)).toEqual([
      "Hard Rock Hotel Goa Calangute",
      "Star City Hotel",
    ]);
  });

  it("ignores a URL used as a title and reads the slug instead", () => {
    const links = captureMmtLinks(
      research([
        {
          title: "https://www.makemytrip.com/hotels/crystal_goa_rooms-details-goa.html",
          url: "https://www.makemytrip.com/hotels/crystal_goa_rooms-details-goa.html",
          content: "",
        },
      ]),
      "Goa",
    );
    expect(links[0].hotelName).toBe("crystal goa rooms");
  });
});

describe("prettyHotelName", () => {
  it("turns a URL slug into readable words", () => {
    expect(prettyHotelName("crystal_goa_rooms_free_wi_fi")).toBe(
      "Crystal Goa Rooms Free Wi Fi",
    );
    expect(prettyHotelName("le-meridien-goa")).toBe("Le Meridien Goa");
  });

  it("leaves a normal hotel name untouched", () => {
    expect(prettyHotelName("Hard Rock Hotel Goa Calangute")).toBe(
      "Hard Rock Hotel Goa Calangute",
    );
    expect(prettyHotelName("Star City Hotel")).toBe("Star City Hotel");
    expect(prettyHotelName("La-Paz Gardens Beacon Hotel")).toBe(
      "La-Paz Gardens Beacon Hotel",
    );
  });
});

describe("decorateSearchOptions — end to end", () => {
  function option(name: string): HotelOption {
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
    };
  }

  it("links each hotel to its own page and fills stars/rating", () => {
    const url = "https://www.makemytrip.com/hotels/star_city_hotel-details-goa.html";
    const source = research([
      {
        title: "Star City Hotel BOOK Goa Hotel - MakeMyTrip",
        url,
        content: "3 Star Hotel in Goa. Overall rating is : 4.57/5, as reviewed by 7 guests.",
      },
    ]);
    const links = captureMmtLinks(source, "Goa");
    expect(matchCapturedLink("Star City Hotel", links)?.seoUrl).toBe(url);

    const [decorated] = decorateSearchOptions([option("Star City Hotel")], links, context, source);
    expect(decorated.bookingUrlKind).toBe("hotel");
    expect(decorated.bookingUrl).toBe(url);
    expect(decorated.stars).toBe(3);
    expect(decorated.guestRating).toBe(4.57);
    expect(decorated.ratingScale).toBe(5);
    expect(decorated.reviewCount).toBe(7);
  });

  it("falls back to a hotel-name search, never the bare home page", () => {
    const [decorated] = decorateSearchOptions([option("Unknown Boutique Stay")], [], context, null);
    expect(decorated.bookingUrlKind).toBe("search");
    expect(decorated.bookingUrl).toContain("/hotels/hotel-listing/");
    expect(new URL(decorated.bookingUrl ?? "").searchParams.get("searchText")).toBe(
      "Unknown Boutique Stay",
    );
  });

  it("leaves stars and rating null when the research is silent", () => {
    const [decorated] = decorateSearchOptions([option("Quiet Hotel")], [], context, research([]));
    expect(decorated.stars).toBeNull();
    expect(decorated.guestRating).toBeNull();
    expect(decorated.ratingScale).toBeNull();
  });
});
