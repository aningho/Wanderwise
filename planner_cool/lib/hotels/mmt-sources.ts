import {
  isSafeMmtUrl,
  learnCityCodeFromUrl,
  parseMmtHotelUrl,
} from "@/lib/hotels/mmt-links";
import type { ResearchResult } from "@/lib/search/tavily";

/**
 * Pulls real MakeMyTrip links out of Tavily results.
 *
 * We never invent a hotel id or slug: anything here came from a URL that
 * Tavily actually returned. City codes seen inside those URLs are learned at
 * the same time so later requests in this process can build exact links.
 */
export type CapturedMmtLink = {
  /** Best-effort hotel name used only for matching, never shown as data. */
  hotelName: string | null;
  hotelId: string | null;
  seoUrl: string | null;
  sourceUrl: string;
};

const GENERIC_TITLE_WORDS = new Set([
  "hotel",
  "hotels",
  "makemytrip",
  "book",
  "booking",
  "details",
  "price",
  "reviews",
  "official",
  "site",
]);

function isGenericTitle(value: string): boolean {
  if (/^https?:\/\//i.test(value) || value.includes("://")) return true;
  const words = value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  return words.length === 0 || words.every((word) => GENERIC_TITLE_WORDS.has(word));
}

function stripTitleSuffix(title: string): string {
  return title
    // "Reviews of Grand Hyatt Goa - MakeMyTrip" -> "Grand Hyatt Goa"
    .replace(/^\s*(reviews?\s+of|review\s+of)\s+/i, "")
    .replace(/\s*[|·-]\s*makemytrip(\.com)?\s*$/i, "")
    .replace(/\bmakemytrip(\.com)?\b/gi, "")
    // "Star City Hotel BOOK Goa Hotel" / "Taj Exotica BOOK Goa Hotel"
    .replace(/\s+BOOK\s+.*$/i, "")
    // Trailing " - Hotel in Goa" / " | Hotel in Goa"
    .replace(/\s*[|·-]\s*hotels?\s+in\s+[\w\s,]+$/i, "")
    .replace(/\s*[|·]\s*$/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Does this URL/title actually refer to the requested city? Used before we
 * learn a city code, so a stray MakeMyTrip link cannot poison the cache.
 */
function mentionsCityName(text: string, cityName: string): boolean {
  const haystack = text.toLowerCase().replace(/[_-]+/g, " ");
  const city = cityName.toLowerCase().trim();
  if (!city) return false;
  const slug = city.replace(/\s+/g, "-");
  return (
    haystack.includes(city) ||
    haystack.includes(slug) ||
    haystack.includes(city.replace(/\s+/g, "_"))
  );
}

/**
 * "the-taj-mahal-palace-mumbai-details-mumbai.html" → "the taj mahal palace mumbai"
 *
 * Real slugs mix hyphens and underscores, and review pages are prefixed with
 * "review-of-", e.g. "review-of-grand_hyatt_goa-details-goa.html".
 */
function hotelNameFromSlug(url: string): string | null {
  try {
    const path = new URL(url).pathname;
    const match = /\/hotels\/([a-z0-9_-]+)-details-[a-z0-9_-]+\.html$/i.exec(path);
    if (!match) return null;
    return (
      match[1]
        .replace(/^review-of-/i, "")
        .replace(/[-_]+/g, " ")
        .replace(/\s+/g, " ")
        .trim() || null
    );
  } catch {
    return null;
  }
}

export function captureMmtLinks(
  research: ResearchResult,
  cityName: string,
): CapturedMmtLink[] {
  const links: CapturedMmtLink[] = [];
  const seen = new Set<string>();

  for (const result of research.results) {
    if (!isSafeMmtUrl(result.url)) continue;

    // Remember city codes from real URLs (e.g. `city=CTGOI`), but only when
    // the URL really is about this city. A random MakeMyTrip link must never
    // teach us a wrong code, which would silently return another town.
    const urlText = `${result.url} ${result.title}`.toLowerCase();
    if (mentionsCityName(urlText, cityName)) {
      learnCityCodeFromUrl(result.url, cityName);
    }

    const { hotelId, seoUrl } = parseMmtHotelUrl(result.url);
    if (!hotelId && !seoUrl) continue;
    if (seen.has(result.url)) continue;
    seen.add(result.url);

    const titleName = stripTitleSuffix(result.title);
    const slugName = seoUrl ? hotelNameFromSlug(seoUrl) : null;

    // Prefer a real hotel name from the page title; fall back to the slug so
    // generic titles ("MakeMyTrip hotel") can still be matched by name.
    const hotelName =
      titleName && !isGenericTitle(titleName) ? titleName : slugName ?? titleName;

    links.push({
      hotelName: hotelName || null,
      hotelId,
      seoUrl,
      sourceUrl: result.url,
    });
  }

  return links;
}

const IGNORED_WORDS = new Set([
  "hotel",
  "hotels",
  "the",
  "and",
  "by",
  "resort",
  "spa",
  "inn",
  "stay",
  "house",
  "palace",
]);

function tokens(value: string): string[] {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 1 && !IGNORED_WORDS.has(token));
}

/**
 * Match a model/scraper hotel name to a captured link by shared words.
 * Deliberately conservative: a weak match must fall back to a search link
 * rather than link someone to the wrong hotel.
 */
export function matchCapturedLink(
  hotelName: string,
  links: CapturedMmtLink[],
): CapturedMmtLink | null {
  const target = tokens(hotelName);
  if (!target.length) return null;

  let best: { link: CapturedMmtLink; score: number } | null = null;
  for (const link of links) {
    if (!link.hotelName) continue;
    const candidate = tokens(link.hotelName);
    if (!candidate.length) continue;

    const shared = target.filter((token) => candidate.includes(token)).length;
    const score = shared / Math.max(target.length, candidate.length);
    const isSubset =
      target.every((token) => candidate.includes(token)) ||
      candidate.every((token) => target.includes(token));

    if ((score >= 0.6 || (isSubset && shared >= 2)) && (!best || score > best.score)) {
      best = { link, score };
    }
  }

  return best?.link ?? null;
}
