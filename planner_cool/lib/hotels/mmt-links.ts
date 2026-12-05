import {
  MMT_CITY_CODES,
  normalizeCityName,
} from "@/lib/hotels/mmt-city-codes";

/**
 * Pure MakeMyTrip (MMT) link builders. No network calls live here, so these
 * run on Vercel and in unit tests without any browser or API key.
 *
 * Date format in MakeMyTrip URLs is MMDDYYYY: 20 December 2026 → "12202026".
 */

const MMT_HOSTS = new Set(["makemytrip.com", "www.makemytrip.com"]);
const MMT_HOTELS_HOME = "https://www.makemytrip.com/hotels/";

export type MmtDate = { year: number; month: number; day: number };

/** Parse a YYYY-MM-DD (or ISO datetime) string without timezone surprises. */
function parseDateOnly(value?: string | null): MmtDate | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function toIso(date: MmtDate): string {
  return `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
}

function addDays(date: MmtDate, days: number): MmtDate {
  const next = new Date(Date.UTC(date.year, date.month - 1, date.day));
  next.setUTCDate(next.getUTCDate() + days);
  return {
    year: next.getUTCFullYear(),
    month: next.getUTCMonth() + 1,
    day: next.getUTCDate(),
  };
}

/** MakeMyTrip date: 20 December 2026 → "12202026". */
export function formatMmtDate(date: string | Date | null | undefined): string | null {
  if (!date) return null;
  if (date instanceof Date) {
    if (Number.isNaN(date.getTime())) return null;
    const month = String(date.getUTCMonth() + 1).padStart(2, "0");
    const day = String(date.getUTCDate()).padStart(2, "0");
    return `${month}${day}${date.getUTCFullYear()}`;
  }
  const parsed = parseDateOnly(date);
  if (!parsed) return null;
  const month = String(parsed.month).padStart(2, "0");
  const day = String(parsed.day).padStart(2, "0");
  return `${month}${day}${parsed.year}`;
}

export type StayDates = {
  checkin: string;
  checkout: string;
  nights: number;
  /** True when the dates were derived instead of coming from the user. */
  assumed: boolean;
  /** Human-readable note for the Assumptions box, or null. */
  assumption: string | null;
};

/**
 * Nights = days minus 1, minimum 1. When no start date was supplied we still
 * need *some* dates for the URL, so we use a reasonable future window and
 * report it as an assumption.
 */
export function computeStayDates(input: {
  days?: number | null;
  startDate?: string | null;
  endDate?: string | null;
}): StayDates {
  const days = Math.max(1, Math.min(21, Math.round(input.days ?? 3)));
  const nights = Math.max(1, days - 1);

  let checkin = parseDateOnly(input.startDate);
  let assumed = false;
  let assumption: string | null = null;

  if (!checkin) {
    const end = parseDateOnly(input.endDate);
    if (end) {
      checkin = addDays(end, -(days - 1));
      assumed = true;
      assumption = `Hotel links use ${toIso(checkin)} to ${toIso(end)} because only the return date was given.`;
    } else {
      // No dates at all: two weeks from today, still clearly labelled.
      const today = new Date();
      const base: MmtDate = {
        year: today.getUTCFullYear(),
        month: today.getUTCMonth() + 1,
        day: today.getUTCDate(),
      };
      checkin = addDays(base, 14);
      assumed = true;
      assumption = `No dates were given, so hotel links use an example stay from ${toIso(checkin)} for ${nights} night${nights === 1 ? "" : "s"}. Change your dates on MakeMyTrip before booking.`;
    }
  }

  const checkout = addDays(checkin, nights);
  return { checkin: toIso(checkin), checkout: toIso(checkout), nights, assumed, assumption };
}

/** Kept as its own small helper because the spec names it explicitly. */
export function computeNights(input: {
  days?: number | null;
  startDate?: string | null;
  endDate?: string | null;
}): StayDates {
  return computeStayDates(input);
}

/**
 * Guest encoding for MakeMyTrip listing/detail URLs.
 *
 * INFERRED FROM EXAMPLES — verify in a browser before trusting it.
 * One room of 2 adults = "2e0e"; four rooms of 1 adult = "1e0e1e0e1e0e1e0e".
 * `rsc` = {rooms}e{adults}e{children}e, one room per 2 adults.
 */
export function encodeGuests(travellers?: number | null): {
  roomStayQualifier: string;
  rsc: string;
} {
  const adults = Math.max(1, Math.min(30, Math.round(travellers ?? 2)));
  const rooms = Math.max(1, Math.ceil(adults / 2));
  const perRoom = Math.floor(adults / rooms);
  const extra = adults % rooms;

  // Give the remainder to the first rooms so the total always matches.
  const roomAdults = Array.from({ length: rooms }, (_, index) =>
    index < extra ? perRoom + 1 : perRoom,
  );

  return {
    roomStayQualifier: roomAdults.map((count) => `${count}e0e`).join(""),
    rsc: `${rooms}e${adults}e0e`,
  };
}

/**
 * Codes learned from real MakeMyTrip URLs seen in Tavily results.
 * Process-local only: it is a hint, never a source of truth.
 */
const learnedCityCodes = new Map<string, string>();

function rememberCityCode(cityName: string, code: string): void {
  const key = normalizeCityName(cityName);
  if (!key || !/^CT[A-Z0-9]{2,6}$/.test(code)) return;
  learnedCityCodes.set(key, code);
}

/** Pull `city=CT...` / `locusId=CT...` pairs out of a real MMT URL. */
export function learnCityCodeFromUrl(url: string, cityName?: string | null): string | null {
  if (!isSafeMmtUrl(url)) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  const city = parsed.searchParams.get("city");
  const locus = parsed.searchParams.get("locusId");
  const code = [city, locus].find((value) => value && /^CT[A-Z0-9]{2,6}$/i.test(value));
  if (!code) return null;

  const upper = code.toUpperCase();
  if (cityName) rememberCityCode(cityName, upper);
  const searchText = parsed.searchParams.get("searchText");
  if (searchText) rememberCityCode(searchText, upper);

  return upper;
}

/**
 * Verified map first, then codes learned from real URLs. Returns null when we
 * have never seen a trustworthy code for this city — callers must then fall
 * back to a search link instead of guessing.
 */
export function resolveCityCode(cityName?: string | null): string | null {
  if (!cityName) return null;
  const key = normalizeCityName(cityName);
  if (!key) return null;

  const known = MMT_CITY_CODES[key];
  if (known) return known;

  const learned = learnedCityCodes.get(key);
  if (learned) return learned;

  // Allow "Goa, India" or "North Goa" style values to match "goa".
  for (const [name, code] of Object.entries(MMT_CITY_CODES)) {
    if (key === name || key.startsWith(`${name} `) || key.endsWith(` ${name}`)) {
      return code;
    }
  }

  if (process.env.NODE_ENV !== "production") {
    console.warn(`[WanderWise hotels] unknown MMT city code: ${cityName}`);
  }
  return null;
}

/** Only https URLs on makemytrip.com may ever be shown to a traveller. */
export function isSafeMmtUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    return MMT_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export type BuildListingUrlInput = {
  cityName: string;
  checkin: string;
  checkout: string;
  travellers?: number | null;
  /**
   * What MakeMyTrip should search for in the listing. Defaults to the city;
   * a hotel name narrows the same city page down to that hotel.
   */
  searchText?: string | null;
};

/**
 * City hotel-listing URL. Unknown city codes return the plain hotels page so
 * MakeMyTrip can never silently show us the wrong town.
 */
export function buildListingUrl(input: BuildListingUrlInput): string {
  const code = resolveCityCode(input.cityName);
  if (!code) return MMT_HOTELS_HOME;

  const checkin = formatMmtDate(input.checkin);
  const checkout = formatMmtDate(input.checkout);
  if (!checkin || !checkout) return MMT_HOTELS_HOME;

  const guests = encodeGuests(input.travellers);
  const params = new URLSearchParams({
    _uCurrency: "INR",
    checkin,
    checkout,
    city: code,
    country: "IN",
    locusId: code,
    locusType: "city",
    roomStayQualifier: guests.roomStayQualifier,
    rsc: guests.rsc,
    searchText: input.searchText?.trim() || input.cityName.trim(),
  });

  return `https://www.makemytrip.com/hotels/hotel-listing/?${params.toString()}`;
}

export type BuildHotelUrlInput = {
  cityName: string;
  checkin: string;
  checkout: string;
  travellers?: number | null;
  hotelId?: string | null;
  seoUrl?: string | null;
  /** Used for the last-resort search link so it finds THIS hotel. */
  hotelName?: string | null;
};

/**
 * Best direct link for one hotel:
 *   1. hotel-details URL when we know the real MakeMyTrip hotelId
 *   2. an SEO hotel page found in a real source (kept exactly as found)
 *   3. a city listing pre-filtered by the hotel's name
 *   4. the plain city listing
 *
 * Step 3 matters: the button must not dump the traveller on the MakeMyTrip
 * home page when we know the hotel's name.
 */
export function buildHotelUrl(input: BuildHotelUrlInput): {
  url: string;
  kind: "hotel" | "search";
} {
  const code = resolveCityCode(input.cityName);
  const checkin = formatMmtDate(input.checkin);
  const checkout = formatMmtDate(input.checkout);

  if (input.hotelId && code && checkin && checkout && /^[A-Za-z0-9_-]{4,40}$/.test(input.hotelId)) {
    const guests = encodeGuests(input.travellers);
    const params = new URLSearchParams({
      hotelId: input.hotelId,
      _uCurrency: "INR",
      checkin,
      checkout,
      city: code,
      country: "IN",
      locusId: code,
      locusType: "city",
      roomStayQualifier: guests.roomStayQualifier,
      rsc: guests.rsc,
    });
    return {
      url: `https://www.makemytrip.com/hotels/hotel-details/?${params.toString()}`,
      kind: "hotel",
    };
  }

  if (input.seoUrl && isSafeMmtUrl(input.seoUrl)) {
    return { url: input.seoUrl, kind: "hotel" };
  }

  return {
    url: buildListingUrl({
      cityName: input.cityName,
      checkin: input.checkin,
      checkout: input.checkout,
      travellers: input.travellers,
      searchText: input.hotelName?.trim() || null,
    }),
    kind: "search",
  };
}

/**
 * Pull the MakeMyTrip hotel id and/or SEO slug out of a URL that Tavily (or
 * the optional browser provider) returned. Only safe MMT URLs are accepted.
 */
export function parseMmtHotelUrl(url?: string | null): {
  hotelId: string | null;
  seoUrl: string | null;
} {
  if (!url || !isSafeMmtUrl(url)) return { hotelId: null, seoUrl: null };

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { hotelId: null, seoUrl: null };
  }

  const hotelId = parsed.searchParams.get("hotelId");
  const cleanId =
    hotelId && /^[A-Za-z0-9_-]{4,40}$/.test(hotelId) ? hotelId : null;

  // SEO hotel pages look like /hotels/<slug>-details-<city>.html.
  // Real MakeMyTrip slugs use BOTH hyphens and underscores, e.g.
  //   /hotels/le_meridien_goa_calangute-details-goa.html
  //   /hotels/review-of-grand_hyatt_goa-details-goa.html
  // Only allowing hyphens used to reject almost every real hotel page and
  // fall back to the city listing, which is why "Book on MakeMyTrip" opened
  // the MakeMyTrip home page instead of that hotel.
  const seoMatch = /\/hotels\/[a-z0-9_-]+-details-[a-z0-9_-]+\.html$/i.test(parsed.pathname);
  return {
    hotelId: cleanId,
    seoUrl: !cleanId && seoMatch ? parsed.toString() : null,
  };
}

export { MMT_HOTELS_HOME };
