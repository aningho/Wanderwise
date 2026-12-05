import { describe, expect, it } from "vitest";

import {
  looksBlocked,
  parseMmtCardHtml,
  parseMmtListingHtml,
  parseMoney,
  parseRating,
  parseReviewCount,
  validateScrapedCity,
} from "@/lib/hotels/mmt-parse";
import {
  MMT_CAPTCHA_FIXTURE,
  MMT_LISTING_FIXTURE,
  MMT_WRONG_CITY_FIXTURE,
} from "@/tests/fixtures/mmt-listing";

describe("number parsers", () => {
  it("parses Indian money formats", () => {
    expect(parseMoney("₹ 12,400")).toBe(12400);
    expect(parseMoney("₹2,150")).toBe(2150);
    expect(parseMoney("1,23,456")).toBe(123456);
    expect(parseMoney("Call us")).toBeNull();
    expect(parseMoney(null)).toBeNull();
  });

  it("parses ratings and review counts", () => {
    expect(parseRating("8.7/10")).toBe(8.7);
    expect(parseRating("4.2")).toBe(4.2);
    expect(parseRating("no rating")).toBeNull();
    expect(parseReviewCount("1,284 reviews")).toBe(1284);
    expect(parseReviewCount("1284")).toBe(1284);
  });
});

describe("parseMmtCardHtml", () => {
  it("extracts every field from a full card", () => {
    const card = `
      <div class="listingRowOuter">
        <a class="hotelLink" href="/hotels/hotel-details/?hotelId=201801231234567">
          <p id="hlistpg_hotel_name">Taj Exotica Resort &amp; Spa, Goa</p>
          <p id="hlistpg_hotel_location">Benaulim, South Goa</p>
          <span data-stars="5">5 star hotel</span>
          <span id="hlistpg_hotel_user_rating">8.7/10</span>
          <p class="reviewCount">1,284 reviews</p>
          <span id="hlistpg_hotel_shown_price">₹ 12,400</span>
          <div class="taxesAndFees">+ ₹ 1,525 taxes &amp; fees</div>
          <span class="blueText">Free breakfast</span>
          <span class="blueText">Pool</span>
        </a>
      </div>`;

    const hotel = parseMmtCardHtml(card);
    expect(hotel).not.toBeNull();
    expect(hotel?.name).toBe("Taj Exotica Resort & Spa, Goa");
    expect(hotel?.area).toBe("Benaulim, South Goa");
    expect(hotel?.pricePerNight).toBe(12400);
    expect(hotel?.taxesAndFees).toBe(1525);
    expect(hotel?.stars).toBe(5);
    expect(hotel?.guestRating).toBe(8.7);
    expect(hotel?.reviewCount).toBe(1284);
    expect(hotel?.amenities).toEqual(["Free breakfast", "Pool"]);
    expect(hotel?.hotelId).toBe("201801231234567");
    expect(hotel?.url).toBe(
      "https://www.makemytrip.com/hotels/hotel-details/?hotelId=201801231234567",
    );
  });

  it("returns null when there is no hotel name", () => {
    expect(parseMmtCardHtml("<div class='listingRowOuter'><p>nothing</p></div>")).toBeNull();
    expect(parseMmtCardHtml("")).toBeNull();
  });

  it("never keeps an unsafe link", () => {
    const hotel = parseMmtCardHtml(
      `<div class="listingRowOuter">
        <a class="hotelLink" href="javascript:alert(1)"><p id="hlistpg_hotel_name">Bad Link Hotel</p></a>
      </div>`,
    );
    expect(hotel?.url).toBeNull();
  });
});

describe("parseMmtListingHtml", () => {
  it("parses every valid card from the saved fixture and skips junk", () => {
    const hotels = parseMmtListingHtml(MMT_LISTING_FIXTURE);
    expect(hotels).toHaveLength(3);
    expect(hotels.map((hotel) => hotel.name)).toEqual([
      "Taj Exotica Resort & Spa, Goa",
      "Zostel Goa (Anjuna)",
      "Bad Link Hotel",
    ]);
    // Amenities are capped at four.
    expect(hotels[0].amenities.length).toBeLessThanOrEqual(4);
    // The SEO card carries no id but keeps its real URL.
    expect(hotels[1].hotelId).toBeNull();
    expect(hotels[1].url).toBe(
      "https://www.makemytrip.com/hotels/zytel-goa-details-goa.html",
    );
  });

  it("returns an empty list for a page with no cards", () => {
    expect(parseMmtListingHtml("<html><body>nothing</body></html>")).toEqual([]);
  });
});

describe("validateScrapedCity", () => {
  it("accepts results that belong to the requested city", () => {
    expect(validateScrapedCity(parseMmtListingHtml(MMT_LISTING_FIXTURE), "Goa")).toBe(true);
  });

  it("rejects a whole result set from another town", () => {
    const hotels = parseMmtListingHtml(MMT_WRONG_CITY_FIXTURE);
    expect(hotels).toHaveLength(2);
    expect(validateScrapedCity(hotels, "Goa")).toBe(false);
  });

  it("returns false for no hotels", () => {
    expect(validateScrapedCity([], "Goa")).toBe(false);
  });
});

describe("looksBlocked", () => {
  it("spots a captcha / access-denied page", () => {
    expect(looksBlocked(MMT_CAPTCHA_FIXTURE)).toBe(true);
  });

  it("treats 403 and 429 as blocked", () => {
    expect(looksBlocked("<html></html>", 403)).toBe(true);
    expect(looksBlocked("<html></html>", 429)).toBe(true);
    expect(looksBlocked("<html></html>", 200)).toBe(false);
  });
});
