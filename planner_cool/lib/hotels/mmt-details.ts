import { normalizeHotelName } from "@/lib/hotels/get-hotels";
import type { ResearchResult } from "@/lib/search/tavily";

/**
 * Pull a hotel's star category and guest rating out of the raw research text.
 *
 * The model is asked to fill these in, but MakeMyTrip snippets are short and
 * it often leaves them null even when the text plainly says "3 Star Hotel" or
 * "Overall rating is : 4/5". These regular expressions read the same public
 * text deterministically, which keeps the rule "never invent data" intact:
 * a value is only returned when the source literally states it.
 *
 * IMPORTANT: a star is only accepted when it sits next to the hotel's own
 * name. Listing pages ("5 Star Hotels in Goa") describe a category, not a
 * particular hotel, so they must not be read as that hotel's stars.
 */

export type ExtractedDetails = {
  stars: number | null;
  guestRating: number | null;
  ratingScale: number | null;
  /** MakeMyTrip band word when the source prints "Very Good(139 RATINGS)". */
  ratingLabel: RatingWords | null;
  reviewCount: number | null;
};

const EMPTY: ExtractedDetails = {
  stars: null,
  guestRating: null,
  ratingScale: null,
  ratingLabel: null,
  reviewCount: null,
};

/** Words that carry no identity, so "Hotel X" and "X" match each other. */
const NOISE = new Set([
  "hotel",
  "hotels",
  "resort",
  "resorts",
  "the",
  "and",
  "by",
  "spa",
  "inn",
  "stay",
  "house",
  "palace",
  "villa",
  "villas",
  "goa",
  "india",
]);

function identityTokens(name: string): string[] {
  return normalizeHotelName(name)
    .split(/\s+/)
    .filter((token) => token.length > 2 && !NOISE.has(token));
}

/** Score how well a piece of text matches a hotel name. 0 means no match. */
function matchScore(text: string, name: string): number {
  const tokens = identityTokens(name);
  if (!tokens.length) return 0;
  const haystack = normalizeHotelName(text);
  const hits = tokens.filter((token) => haystack.includes(token)).length;
  return hits / tokens.length;
}

/** The window of text around the first mention of the hotel. */
function windowAround(text: string, name: string, radius = 320): string {
  const tokens = identityTokens(name);
  const haystack = text.toLowerCase();
  let index = -1;
  for (const token of tokens) {
    const found = haystack.indexOf(token);
    if (found !== -1) {
      index = found;
      break;
    }
  }
  if (index === -1) return text.slice(0, radius);
  return text.slice(Math.max(0, index - 80), index + radius);
}

/**
 * "3 Star Hotel" / "5-star" / "4 Star property".
 * Rejects category pages like "5 Star Hotels in Goa" and "Top 5 star hotels".
 */
export function parseStars(text: string): number | null {
  const patterns = [
    /(\d)\s*[- ]?\s*star\s+hotel\b(?!s)/gi,
    /(\d)\s*[- ]?\s*star\s+property\b/gi,
    /(\d)\s*[- ]?\s*star\s+resort\b/gi,
    /star\s+(?:category|rating)\s*[:\-]?\s*(\d)\b/gi,
  ];

  for (const pattern of patterns) {
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
      const value = Number(match[1]);
      // Look back a little: a plural "hotels" right after means a category page.
      const after = text.slice(match.index, match.index + match[0].length + 12);
      if (/\bhotels\b/i.test(after)) continue;
      if (value >= 1 && value <= 5) return value;
    }
  }
  return null;
}

/**
 * "Overall rating is : 4/5", "4.5 out of 5", "4.3 Excellent (3698 Ratings)".
 * Returns the number and the scale the source used.
 *
 * MakeMyTrip also prints a word instead of a number — "Very Good(139
 * RATINGS)" or "Excellent(3698 Ratings)". Those are their own band labels,
 * not a score out of 5 or 10, so they are kept as text rather than turned
 * into a made-up number.
 */
export type RatingWords = "Exceptional" | "Excellent" | "Very Good" | "Good" | "Average";

const RATING_WORDS: { words: RatingWords; regex: RegExp }[] = [
  { words: "Exceptional", regex: /\bexceptional\s*\(\s*[\d,]+\s*ratings?\s*\)/i },
  { words: "Excellent", regex: /\bexcellent\s*\(\s*[\d,]+\s*ratings?\s*\)/i },
  { words: "Very Good", regex: /\bvery\s+good\s*\(\s*[\d,]+\s*ratings?\s*\)/i },
  { words: "Good", regex: /\bgood\s*\(\s*[\d,]+\s*ratings?\s*\)/i },
  { words: "Average", regex: /\baverage\s*\(\s*[\d,]+\s*ratings?\s*\)/i },
];

export function parseRatingWords(text: string): RatingWords | null {
  for (const { words, regex } of RATING_WORDS) {
    if (regex.test(text)) return words;
  }
  return null;
}

export function parseRating(text: string): { value: number; scale: number } | null {
  const patterns: { regex: RegExp; scale?: number }[] = [
    { regex: /overall\s+rating\s*(?:is)?\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*(?:\/|out of)\s*(\d+)/i },
    { regex: /(\d+(?:\.\d+)?)\s*(?:\/|out of)\s*(\d+)\b/i },
    { regex: /rating\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*(?:\/|out of)\s*(\d+)/i },
    { regex: /(\d+(?:\.\d+)?)\s*excellent\s*\(\s*[\d,]+\s*ratings?\s*\)/i, scale: 5 },
    { regex: /rated\s+(\d+(?:\.\d+)?)\s*(?:\/|out of)\s*(\d+)/i },
  ];

  for (const { regex, scale } of patterns) {
    const match = regex.exec(text);
    if (!match) continue;
    const value = Number(match[1]);
    const explicitScale = match[2] ? Number(match[2]) : scale ?? null;
    if (!Number.isFinite(value) || value <= 0) continue;
    if (explicitScale !== 5 && explicitScale !== 10) continue;
    if (value > explicitScale) continue;
    return { value, scale: explicitScale };
  }
  return null;
}

/** "(1378 Ratings)" / "1,234 reviews" / "reviewed by 7 guests". */
export function parseReviews(text: string): number | null {
  const patterns = [
    /\(\s*([\d,]+)\s*ratings?\s*\)/i,
    /([\d,]+)\s*reviews?\b/i,
    /reviewed\s+by\s+([\d,]+)\s+guests?/i,
    /([\d,]+)\s+ratings?\b/i,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (!match) continue;
    const value = Number(match[1].replace(/,/g, ""));
    if (Number.isFinite(value) && value > 0) return value;
  }
  return null;
}

/**
 * Details for one hotel, taken from the research results that actually
 * mention it. Returns nulls when the text says nothing.
 */
export function extractHotelDetails(
  hotelName: string,
  research: ResearchResult | null,
): ExtractedDetails {
  if (!research?.results.length || !hotelName.trim()) return EMPTY;

  // Only use results that genuinely talk about this hotel, best match first.
  const candidates = research.results
    .map((result) => ({
      result,
      text: `${result.title}\n${result.content}`,
    }))
    .map((item) => ({ ...item, score: matchScore(item.text, hotelName) }))
    .filter((item) => item.score >= 0.6)
    .sort((a, b) => b.score - a.score);

  if (!candidates.length) return EMPTY;

  for (const candidate of candidates) {
    const window = windowAround(candidate.text, hotelName);
    const stars = parseStars(window) ?? parseStars(candidate.text);
    const rating = parseRating(window) ?? parseRating(candidate.text);
    const ratingLabel = parseRatingWords(window) ?? parseRatingWords(candidate.text);
    const reviews = parseReviews(window) ?? parseReviews(candidate.text);

    if (
      stars !== null ||
      rating !== null ||
      ratingLabel !== null ||
      reviews !== null
    ) {
      return {
        stars,
        guestRating: rating?.value ?? null,
        ratingScale: rating?.scale ?? null,
        ratingLabel,
        reviewCount: reviews,
      };
    }
  }

  return EMPTY;
}
