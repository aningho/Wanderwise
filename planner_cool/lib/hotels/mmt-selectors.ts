/**
 * MakeMyTrip DOM selectors for the OPTIONAL Playwright provider.
 *
 * These are UNVERIFIED starting points taken from the owner's own Python
 * script. MakeMyTrip changes class names often, so every field has several
 * fallbacks and a missing selector must never throw — it just returns null.
 *
 * Verify them in a real browser before turning ENABLE_MMT_BROWSER on, then
 * update this one file only.
 */
export const MMT_CARD_SELECTORS: string[] = [
  "div.listingRowOuter",
  "[data-testid='hotel-card']",
  "div.hotel-card",
];

export const MMT_FIELD_SELECTORS = {
  name: ["#hlistpg_hotel_name", "p.hotelName", "[data-testid='hotel-name']"],
  area: [
    "#hlistpg_hotel_location",
    "p.location",
    "[data-testid='hotel-location']",
    ".hotelAddress",
  ],
  pricePerNight: [
    "#hlistpg_hotel_shown_price",
    "span.hotelPrice",
    "[data-testid='hotel-price']",
    "div.priceSection",
  ],
  taxesAndFees: ["div.taxesAndFees", "p.taxText", "[data-testid='hotel-taxes']", "span.tax"],
  stars: ["[data-stars]", "[aria-label*='star']", "span.starRating"],
  guestRating: [
    "#hlistpg_hotel_user_rating",
    "span.userRating",
    "[data-testid='hotel-rating']",
  ],
  reviewCount: ["p.reviewCount", "span.reviews", "[data-testid='hotel-reviews']"],
  amenities: ["span.blueText", "li.amenity", "[data-testid='amenity']"],
  link: ["a.hotelLink", "a[href*='hotel-details']", "a[href*='-details-']"],
} as const;

/** Text that means MakeMyTrip blocked the automated visit. */
export const MMT_BLOCKED_TEXT = [
  "captcha",
  "access denied",
  "access-denied",
  "you don't have permission",
  "unusual traffic",
  "verify you are a human",
  "are you a robot",
] as const;

export const MMT_BLOCKED_STATUS = [401, 403, 429] as const;
