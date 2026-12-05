import { todayISO } from "@/lib/dates";
import {
  captureMmtLinks,
  matchCapturedLink,
  type CapturedMmtLink,
} from "@/lib/hotels/mmt-sources";
import {
  MMT_HOTELS_HOME,
  buildHotelUrl,
  buildListingUrl,
  computeStayDates,
  formatMmtDate,
  encodeGuests,
  resolveCityCode,
} from "@/lib/hotels/mmt-links";
import { fetchMmtHotels } from "@/lib/hotels/providers/mmt-browser";
import { extractHotelDetails } from "@/lib/hotels/mmt-details";
import type { ScrapedHotel } from "@/lib/hotels/mmt-parse";
import type { ResearchResult } from "@/lib/search/tavily";
import type { EnrichmentRequest, HotelOption } from "@/lib/schemas/enrichment";

/**
 * Hotel orchestration for Part 1.
 *
 * Two independent layers:
 *  - the always-on search path (Tavily → Gemini → our link builders)
 *  - the OPTIONAL Playwright provider, off unless ENABLE_MMT_BROWSER=true
 *
 * Both are merged by hotel name. Neither may ever crash the request: a failed
 * provider just contributes nothing.
 */

/**
 * Taxes are rules, not facts, so this estimate is a single named constant and
 * is always shown as an `estimate`. Check the current GST slabs for hotels
 * before changing it.
 */
export const HOTEL_TAX_ESTIMATE_RATE = 0.12;

export type HotelsRequest = EnrichmentRequest;

export type GetHotelsResult = {
  options: HotelOption[];
  sources: { title: string; url: string }[];
  checkedAt: string;
  note: string | null;
  /** URLs we built ourselves, allowed to be shown even when not in Tavily. */
  extraAllowedUrls: string[];
  assumptions: string[];
  listingUrl: string;
};

function round(value: number): number {
  return Math.round(value);
}

/** "Radisson Blu Goa" and "radisson blu, goa" should be the same hotel. */
export function normalizeHotelName(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\b(hotel|hotels|the|resort|spa|by|and)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * MakeMyTrip URLs sometimes reach us as the hotel name, because the source
 * title was just the link. "crystal_goa_rooms_free_wi_fi" is not a made-up
 * name — it is the real slug — but it should be shown as words, not code.
 * A normal name is returned untouched.
 */
export function prettyHotelName(name: string): string {
  const value = name.trim();
  if (!value) return value;

  const looksLikeSlug = /^[a-z0-9]+(?:[-_][a-z0-9]+)+$/i.test(value) || /[_]/.test(value);
  if (!looksLikeSlug) return value;

  return value
    .split(/[-_]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/**
 * Turn one scraped card into a card-ready option. Prices from MakeMyTrip are
 * per night BEFORE tax, so the total is quoted as "before taxes" unless the
 * page also showed taxes and fees.
 */
export function optionFromScraped(
  hotel: ScrapedHotel,
  context: LinkContext,
  tier: HotelOption["tier"],
): HotelOption {
  const link = buildHotelUrl({
    cityName: context.cityName,
    checkin: context.checkin,
    checkout: context.checkout,
    travellers: context.travellers,
    hotelId: hotel.hotelId,
    seoUrl: hotel.url && hotel.hotelId ? null : hotel.url,
  });

  const perNight = hotel.pricePerNight;
  const taxes = hotel.taxesAndFees;
  const total =
    perNight === null
      ? null
      : taxes !== null
        ? perNight * context.nights + taxes
        : perNight * context.nights;

  return {
    tier,
    name: hotel.name,
    stars: hotel.stars,
    guestRating: hotel.guestRating,
    reviewCount: hotel.reviewCount,
    area: hotel.area,
    pricePerNight: perNight,
    totalForStay: total,
    priceStatus: perNight !== null ? "found" : "na",
    amenities: hotel.amenities,
    reviewHighlights: [],
    bookingUrl: link.url,
    sourceName: "makemytrip.com",
    sourceUrl: hotel.url,
    checkedAt: todayISO(),
    mmtHotelId: hotel.hotelId,
    taxesAndFees: taxes,
    bookingUrlKind: link.kind,
    priceSource: "browser",
  };
}

export type LinkContext = {
  cityName: string;
  checkin: string;
  checkout: string;
  nights: number;
  travellers: number;
};

export function linkContextFor(request: HotelsRequest): LinkContext {
  const stay = computeStayDates(request);
  return {
    cityName: request.destination,
    checkin: stay.checkin,
    checkout: stay.checkout,
    nights: stay.nights,
    travellers: request.people ?? 2,
  };
}

/**
 * Attach MakeMyTrip links and the new optional fields to the model's options.
 * The model only supplies facts from the research; the link choice is ours.
 */
export function decorateSearchOptions(
  options: HotelOption[],
  links: CapturedMmtLink[],
  context: LinkContext,
  research?: ResearchResult | null,
): HotelOption[] {
  return options.map((option) => {
    const matched = matchCapturedLink(option.name, links);
    const link = buildHotelUrl({
      cityName: context.cityName,
      checkin: context.checkin,
      checkout: context.checkout,
      travellers: context.travellers,
      hotelId: matched?.hotelId ?? null,
      seoUrl: matched?.seoUrl ?? null,
      // Last resort: search the city listing for this hotel's name.
      hotelName: option.name,
    });

    const perNight = option.pricePerNight;
    const nights = Math.max(1, context.nights);
    const totalForStay =
      perNight === null
        ? null
        : option.taxesAndFees !== null && option.taxesAndFees !== undefined
          ? perNight * nights + option.taxesAndFees
          : perNight * nights;

    // Stars and guest rating are often left null by the model even when the
    // research states them. Read them from the same source text instead of
    // guessing; anything the text does not say stays null.
    const details = extractHotelDetails(option.name, research ?? null);

    return {
      ...option,
      stars: option.stars ?? details.stars,
      guestRating: option.guestRating ?? details.guestRating,
      reviewCount: option.reviewCount ?? details.reviewCount,
      ratingScale: details.ratingScale ?? null,
      ratingLabel: details.ratingLabel ?? null,
      totalForStay,
      bookingUrl: link.url,
      bookingUrlKind: link.kind,
      mmtHotelId: matched?.hotelId ?? null,
      taxesAndFees: option.taxesAndFees ?? null,
      priceSource: "search" as const,
      // The model may only claim "found" for a price the research stated; a
      // null price can never be "found".
      priceStatus: perNight === null ? ("na" as const) : option.priceStatus,
    };
  });
}

/**
 * Merge scraped (browser) and search options by hotel name. A scraped hotel
 * wins on price and link; search fills gaps like review highlights and
 * amenities.
 */
export function mergeHotelOptions(
  scraped: HotelOption[],
  search: HotelOption[],
): HotelOption[] {
  const result: HotelOption[] = [];
  const usedSearch = new Set<number>();

  for (const primary of scraped) {
    const key = normalizeHotelName(primary.name);
    const matchIndex = search.findIndex(
      (candidate) => normalizeHotelName(candidate.name) === key,
    );
    if (matchIndex === -1 || usedSearch.has(matchIndex)) {
      result.push(primary);
      continue;
    }
    usedSearch.add(matchIndex);
    const secondary = search[matchIndex];
    result.push({
      ...secondary,
      ...primary,
      amenities: primary.amenities.length ? primary.amenities : secondary.amenities,
      reviewHighlights: secondary.reviewHighlights,
      guestRating: primary.guestRating ?? secondary.guestRating,
      reviewCount: primary.reviewCount ?? secondary.reviewCount,
      stars: primary.stars ?? secondary.stars,
      area: primary.area ?? secondary.area,
    });
  }

  search.forEach((option, index) => {
    if (!usedSearch.has(index)) result.push(option);
  });

  return result;
}

const TIERS: HotelOption["tier"][] = ["Budget", "Best value", "Comfort"];

/** Drop duplicate hotel names, keeping the first (best) occurrence. */
export function dedupeByName(options: HotelOption[]): HotelOption[] {
  const seen = new Set<string>();
  return options.filter((option) => {
    const key = normalizeHotelName(option.name);
    if (!key) return false;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Keep at most three cards, one per tier. We never copy the same hotel into
 * two tiers: if the model returned fewer distinct hotels, fewer cards is the
 * honest result.
 */
export function toThreeTiers(options: HotelOption[]): HotelOption[] {
  const unique = dedupeByName(options);
  const result: HotelOption[] = [];
  for (const tier of TIERS) {
    const found = unique.find((option) => option.tier === tier);
    if (found) result.push(found);
  }
  // Fill any remaining slot with a hotel that has not been used yet, keeping
  // the model's own best-value ordering.
  for (const option of unique) {
    if (result.length >= 3) break;
    if (!result.some((item) => normalizeHotelName(item.name) === normalizeHotelName(option.name))) {
      result.push(option);
    }
  }
  return result;
}

/**
 * The always-on half: research + the model's organisation + our links.
 * Returns null when there is nothing usable so the caller can fall back to a
 * search-only payload instead of failing.
 */
export function buildHotelsResponse(input: {
  options: HotelOption[];
  research: ResearchResult | null;
  context: LinkContext;
  scraped: HotelOption[];
  assumptions?: string[];
  note?: string | null;
}): GetHotelsResult {
  const links = input.research ? captureMmtLinks(input.research, input.context.cityName) : [];
  const search = decorateSearchOptions(input.options, links, input.context, input.research);
  const merged = mergeHotelOptions(input.scraped, search);
  const options = toThreeTiers(merged).map((option) => ({
    ...option,
    // The source sometimes hands us a URL slug as the name. Show words, not
    // "crystal_goa_rooms_free_wi_fi", but keep the real link as it is.
    name: prettyHotelName(option.name),
    // A guessed tax estimate must never masquerade as a found total.
    totalForStay:
      option.totalForStay ??
      (option.pricePerNight !== null
        ? round(option.pricePerNight * input.context.nights)
        : null),
    priceStatus:
      option.pricePerNight === null ? ("na" as const) : option.priceStatus,
  }));

  const listingUrl = buildListingUrl({
    cityName: input.context.cityName,
    checkin: input.context.checkin,
    checkout: input.context.checkout,
    travellers: input.context.travellers,
  });

  return {
    options,
    sources: input.research?.sources ?? [],
    checkedAt: todayISO(),
    note:
      input.note ??
      (options.length
        ? "Prices seen on this date. MakeMyTrip shows the room price before taxes — confirm the final amount on MakeMyTrip before paying."
        : null),
    extraAllowedUrls: [
      listingUrl,
      MMT_HOTELS_HOME,
      ...options.map((option) => option.bookingUrl).filter((url): url is string => Boolean(url)),
    ],
    assumptions: (input.assumptions ?? []).filter(Boolean),
    listingUrl,
  };
}

/** Optional browser layer. Never throws; returns [] when off or blocked. */
export async function tryBrowserProvider(request: HotelsRequest): Promise<HotelOption[]> {
  try {
    const scraped = await fetchMmtHotels({
      cityName: request.destination,
      days: request.days,
      startDate: request.startDate,
      endDate: request.endDate,
      travellers: request.people,
    });
    if (!scraped?.hotels.length) return [];

    const context = linkContextFor(request);
    return scraped.hotels
      .slice(0, 6)
      .map((hotel, index) =>
        optionFromScraped(hotel, context, TIERS[Math.min(index, TIERS.length - 1)]),
      );
  } catch {
    // Never let the optional provider break a request.
    if (process.env.NODE_ENV !== "production") {
      console.warn("[WanderWise hotels] browser provider unavailable, using search data only");
    }
    return [];
  }
}

/**
 * Small helpers exposed for the route and for the quote block in the UI.
 */
export function listingUrlFor(request: HotelsRequest): string {
  const context = linkContextFor(request);
  return buildListingUrl({
    cityName: context.cityName,
    checkin: context.checkin,
    checkout: context.checkout,
    travellers: context.travellers,
  });
}

export function hotelUrlContext(request: HotelsRequest) {
  const context = linkContextFor(request);
  return {
    ...context,
    cityCode: resolveCityCode(context.cityName),
    checkinMmt: formatMmtDate(context.checkin),
    checkoutMmt: formatMmtDate(context.checkout),
    guests: encodeGuests(context.travellers),
  };
}
