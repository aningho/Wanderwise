import { isSafeMmtUrl, parseMmtHotelUrl } from "@/lib/hotels/mmt-links";
import { MMT_CARD_SELECTORS, MMT_FIELD_SELECTORS } from "@/lib/hotels/mmt-selectors";

/**
 * Parses MakeMyTrip hotel cards out of raw HTML.
 *
 * Deliberately string-based (not DOM-based) so it can be unit-tested with a
 * hand-written HTML fixture and without pulling a browser into the test suite.
 * The optional Playwright provider serialises each card with outerHTML and
 * calls this same function.
 *
 * Every field is optional: an unknown value is null, never a guess.
 */
export type ScrapedHotel = {
  name: string;
  area: string | null;
  pricePerNight: number | null;
  taxesAndFees: number | null;
  stars: number | null;
  guestRating: number | null;
  reviewCount: number | null;
  amenities: string[];
  url: string | null;
  hotelId: string | null;
};

const ABSOLUTE_MMT = "https://www.makemytrip.com";

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Strip tags, decode a few entities and squash whitespace. */
export function textOf(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Turn one of our simple selectors into a regex that captures the element's
 * inner HTML. Supported forms: `#id`, `.class`, `tag.class`, `tag#id`,
 * `[attr]`, `[attr='value']`, `[attr*='value']`, and a bare `tag`.
 */
function selectorToRegex(selector: string): RegExp | null {
  const value = selector.trim();
  if (!value) return null;

  const body = (tag: string, condition: string) =>
    new RegExp(`<${tag}\\b[^>]*${condition}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i");

  if (value.startsWith("#")) {
    return body("[a-z0-9]+", `id=["']${escapeRegExp(value.slice(1))}["']`);
  }
  if (value.startsWith(".")) {
    return body(
      "[a-z0-9]+",
      `class=["'][^"']*\\b${escapeRegExp(value.slice(1))}\\b[^"']*["']`,
    );
  }
  if (value.startsWith("[")) {
    const inner = value.slice(1, -1);
    const wildcard = /^([\w-]+)\*=\s*['"]?([^'"\]]+)['"]?$/.exec(inner);
    if (wildcard) {
      return body("[a-z0-9]+", `${escapeRegExp(wildcard[1])}*=["'][^"']*${escapeRegExp(wildcard[2])}[^"']*["']`);
    }
    const equals = /^([\w-]+)\s*=\s*['"]?([^'"\]]+)['"]?$/.exec(inner);
    if (equals) {
      return body("[a-z0-9]+", `${escapeRegExp(equals[1])}=["']${escapeRegExp(equals[2])}["']`);
    }
    return body("[a-z0-9]+", `\\b${escapeRegExp(inner)}\\b`);
  }

  const tagClass = /^([a-z0-9]+)\.([\w-]+)$/i.exec(value);
  if (tagClass) {
    return body(tagClass[1], `class=["'][^"']*\\b${escapeRegExp(tagClass[2])}\\b[^"']*["']`);
  }
  const tagId = /^([a-z0-9]+)#([\w-]+)$/i.exec(value);
  if (tagId) {
    return body(tagId[1], `id=["']${escapeRegExp(tagId[2])}["']`);
  }
  if (/^[a-z0-9]+$/i.test(value)) return body(value, "");
  return null;
}

/** First matching element's inner HTML. */
export function innerHtmlOf(html: string, selector: string): string | null {
  const pattern = selectorToRegex(selector);
  if (!pattern) return null;
  const match = pattern.exec(html);
  return match ? match[1] : null;
}

/** Every matching element's inner HTML. */
export function allInnerHtml(html: string, selector: string): string[] {
  const pattern = selectorToRegex(selector);
  if (!pattern) return [];
  const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
  const global = new RegExp(pattern.source, flags);
  const found: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = global.exec(html)) !== null) {
    found.push(match[1]);
    if (match[0].length === 0) global.lastIndex += 1; // safety for empty matches
  }
  return found;
}

function firstText(html: string, selectors: readonly string[]): string | null {
  for (const selector of selectors) {
    const inner = innerHtmlOf(html, selector);
    const text = inner ? textOf(inner) : "";
    if (text) return text;
  }
  return null;
}

/** "₹4,500" / "4,500" / "₹ 1,23,456" → 4500 / 4500 / 123456. */
export function parseMoney(text: string | null | undefined): number | null {
  if (!text) return null;
  const digits = text.replace(/[^\d]/g, "");
  if (!digits) return null;
  const value = Number(digits);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.round(value);
}

/** "8.4/10" / "4.2" → 8.4 / 4.2 (kept exactly as the source shows it). */
export function parseRating(text: string | null | undefined): number | null {
  if (!text) return null;
  const match = /(\d+(?:\.\d+)?)/.exec(text);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) && value > 0 && value <= 10 ? value : null;
}

/** "1,234 reviews" → 1234. */
export function parseReviewCount(text: string | null | undefined): number | null {
  if (!text) return null;
  const match = /([\d,]{1,9})/.exec(text);
  if (!match) return null;
  const value = Number(match[1].replace(/,/g, ""));
  return Number.isFinite(value) && value > 0 ? value : null;
}

function parseStars(html: string): number | null {
  const dataStars = /data-stars=["'](\d)["']/i.exec(html);
  if (dataStars) return Math.min(5, Number(dataStars[1]));

  const label = /aria-label=["']([^"']*star[^"']*)["']/i.exec(html);
  if (label) {
    const value = parseRating(label[1]);
    if (value !== null) return Math.min(5, Math.round(value));
  }

  // Count filled-star icons in the card as a last resort.
  const filled = (html.match(/class=["'][^"']*\bstar[^"']*\b(?:filled|active|solid)\b[^"']*["']/gi) ?? [])
    .length;
  return filled > 0 ? Math.min(5, filled) : null;
}

/** Find the first href in the card, normalised to a safe absolute MMT URL. */
function extractHref(html: string): string | null {
  for (const selector of MMT_FIELD_SELECTORS.link) {
    const inner = innerHtmlOf(html, selector);
    // A link selector usually points at the <a> element itself, so look for
    // an href either on the whole card near that selector or on any anchor.
    const scope = inner ?? html;
    const href = /href=["']([^"']+)["']/i.exec(scope)?.[1];
    if (href) return href;
  }
  return /<a[^>]*href=["']([^"']+)["']/i.exec(html)?.[1] ?? null;
}

function toAbsoluteMmtUrl(href: string | null): string | null {
  if (!href) return null;
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith("#") || trimmed.toLowerCase().startsWith("javascript:")) {
    return null;
  }
  const absolute = trimmed.startsWith("http")
    ? trimmed
    : `${ABSOLUTE_MMT}${trimmed.startsWith("/") ? "" : "/"}${trimmed}`;
  return isSafeMmtUrl(absolute) ? absolute : null;
}

/** Parse one hotel card. Returns null when there is no usable hotel name. */
export function parseMmtCardHtml(html: string): ScrapedHotel | null {
  if (!html || !html.trim()) return null;

  const name = firstText(html, MMT_FIELD_SELECTORS.name);
  if (!name) return null;

  const amenities: string[] = [];
  for (const selector of MMT_FIELD_SELECTORS.amenities) {
    for (const inner of allInnerHtml(html, selector)) {
      const text = textOf(inner);
      if (text && text.length <= 40 && !amenities.includes(text)) amenities.push(text);
      if (amenities.length >= 4) break;
    }
    if (amenities.length >= 4) break;
  }

  const url = toAbsoluteMmtUrl(extractHref(html));
  const parsedUrl = parseMmtHotelUrl(url);

  return {
    name,
    area: firstText(html, MMT_FIELD_SELECTORS.area),
    pricePerNight: parseMoney(firstText(html, MMT_FIELD_SELECTORS.pricePerNight)),
    taxesAndFees: parseMoney(firstText(html, MMT_FIELD_SELECTORS.taxesAndFees)),
    stars: parseStars(html),
    guestRating: parseRating(firstText(html, MMT_FIELD_SELECTORS.guestRating)),
    reviewCount: parseReviewCount(firstText(html, MMT_FIELD_SELECTORS.reviewCount)),
    amenities: amenities.slice(0, 4),
    url,
    hotelId: parsedUrl.hotelId,
  };
}

/** Find the closing tag that balances the opening tag at `start`. */
function findClosingTag(html: string, start: number, tag: string): number {
  const open = new RegExp(`<${tag}\\b[^>]*>`, "gi");
  const close = new RegExp(`</${tag}>`, "gi");
  let depth = 0;
  let cursor = start;

  while (cursor < html.length) {
    open.lastIndex = cursor;
    close.lastIndex = cursor;
    const nextOpen = open.exec(html);
    const nextClose = close.exec(html);
    if (!nextClose) return html.length;

    if (nextOpen && nextOpen.index < nextClose.index) {
      depth += 1;
      cursor = nextOpen.index + nextOpen[0].length;
    } else {
      depth -= 1;
      cursor = nextClose.index + nextClose[0].length;
      if (depth <= 0) return cursor;
    }
  }
  return html.length;
}

/** Split a listing page into cards using one card selector. */
function splitCards(html: string, selector: string): string[] {
  const tagMatch = /^([a-z0-9]+)(?:[.#]([\w-]+))?$/i.exec(selector);
  if (!tagMatch) return [];
  const [, tag, token] = tagMatch;
  const isId = selector.includes("#");

  const opener = new RegExp(
    `<${tag}\\b[^>]*${isId ? `id=["']${escapeRegExp(token)}["']` : `class=["'][^"']*\\b${escapeRegExp(token)}\\b`}[^>]*>`,
    "gi",
  );

  const cards: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = opener.exec(html)) !== null) {
    const end = findClosingTag(html, match.index, tag);
    if (end > match.index) cards.push(html.slice(match.index, end));
  }
  return cards;
}

/**
 * Parse every hotel card on a listing page. Tries each known card selector in
 * turn and returns the first that yields hotels.
 */
export function parseMmtListingHtml(html: string): ScrapedHotel[] {
  if (!html) return [];

  for (const selector of MMT_CARD_SELECTORS) {
    const hotels = splitCards(html, selector)
      .map((card) => parseMmtCardHtml(card))
      .filter((hotel): hotel is ScrapedHotel => hotel !== null);
    if (hotels.length) return hotels;
  }
  return [];
}

/**
 * A wrong MakeMyTrip city code silently returns hotels from a nearby town.
 * We treat a card as "clearly elsewhere" when its name/area names another
 * well-known city and never mentions the requested one.
 */
const OTHER_CITY_NAMES = [
  "mumbai",
  "delhi",
  "jaipur",
  "udaipur",
  "jodhpur",
  "agra",
  "varanasi",
  "shimla",
  "manali",
  "dharamshala",
  "pune",
  "bengaluru",
  "bangalore",
  "mysuru",
  "mysore",
  "chennai",
  "hyderabad",
  "kochi",
  "cochin",
  "munnar",
  "ooty",
  "darjeeling",
  "kolkata",
  "ahmedabad",
  "amritsar",
  "rishikesh",
  "haridwar",
  "dubai",
  "abu dhabi",
  "bangkok",
  "singapore",
  "colombo",
  "kathmandu",
];

function mentionsCity(text: string, cityName: string): boolean {
  const haystack = text.toLowerCase();
  const needle = cityName.trim().toLowerCase();
  if (!needle) return false;
  if (haystack.includes(needle)) return true;
  const first = needle.split(/\s+/)[0];
  return first.length >= 4 && haystack.includes(first);
}

export function validateScrapedCity(hotels: ScrapedHotel[], cityName: string): boolean {
  if (!hotels.length) return false;
  const requested = cityName.trim().toLowerCase();
  if (!requested) return false;

  let elsewhere = 0;
  for (const hotel of hotels) {
    const haystack = `${hotel.name} ${hotel.area ?? ""}`.toLowerCase();
    if (mentionsCity(haystack, cityName)) continue;
    const other = OTHER_CITY_NAMES.find(
      (name) => !requested.includes(name) && haystack.includes(name),
    );
    if (other) elsewhere += 1;
  }

  return elsewhere <= hotels.length / 2;
}

/** True when a fetched page looks like a bot wall instead of a hotel list. */
export function looksBlocked(html: string, status?: number): boolean {
  if (status && [401, 403, 429].includes(status)) return true;
  const text = textOf(html).toLowerCase();
  return /captcha|access denied|unusual traffic|verify you are a human|are you a robot/.test(text);
}
