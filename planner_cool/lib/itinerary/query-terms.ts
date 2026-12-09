import { ALL_INTERESTS } from "@/lib/constants";

/**
 * Static interest -> Google Places query terms.
 *
 * The old pipeline asked Gemini for search wording. Wording does not need a
 * model: each supported interest has a hand-written phrase that reads well to
 * Places' text search. Unknown free-text interests never reach here; they are
 * handled by the itinerary call's `notes` field.
 */

export type InterestKey = (typeof ALL_INTERESTS)[number];

type InterestTerms = {
  /** Added to the main tourist query. */
  query: string;
  /** Small weight used when scoring results; mirrors the query intent. */
  terms: string[];
  sunrise: boolean;
  sunset: boolean;
  nightlife: boolean;
  shopping: boolean;
};

export const INTEREST_TERMS: Record<InterestKey, InterestTerms> = {
  Adventure: {
    query: "adventure activities trekking viewpoints",
    terms: ["trek", "hike", "adventure", "rafting", "trail"],
    sunrise: true,
    sunset: true,
    nightlife: false,
    shopping: false,
  },
  Nature: {
    query: "national park lake garden nature reserve",
    terms: ["park", "lake", "garden", "nature", "wildlife", "viewpoint"],
    sunrise: true,
    sunset: true,
    nightlife: false,
    shopping: false,
  },
  Food: {
    query: "street food market local cuisine bazaar",
    terms: ["market", "food", "restaurant", "cafe", "bazaar"],
    sunrise: false,
    sunset: false,
    nightlife: false,
    shopping: false,
  },
  History: {
    query: "historic fort palace monument heritage",
    terms: ["fort", "palace", "museum", "monument", "heritage", "mahal"],
    sunrise: false,
    sunset: true,
    nightlife: false,
    shopping: false,
  },
  Art: {
    query: "art gallery museum craft centre",
    terms: ["gallery", "museum", "art", "craft"],
    sunrise: false,
    sunset: false,
    nightlife: false,
    shopping: true,
  },
  Architecture: {
    query: "architecture heritage building temple haveli",
    terms: ["architecture", "temple", "haveli", "building", "fort"],
    sunrise: false,
    sunset: true,
    nightlife: false,
    shopping: false,
  },
  Wildlife: {
    query: "wildlife sanctuary safari national park",
    terms: ["wildlife", "sanctuary", "park", "zoo"],
    sunrise: true,
    sunset: false,
    nightlife: false,
    shopping: false,
  },
  Gaming: {
    query: "gaming arcade entertainment centre",
    terms: ["arcade", "entertainment", "gaming"],
    sunrise: false,
    sunset: false,
    nightlife: true,
    shopping: true,
  },
  Nightlife: {
    query: "nightlife bars live music lounge",
    terms: ["bar", "pub", "club", "lounge", "nightlife"],
    sunrise: false,
    sunset: false,
    nightlife: true,
    shopping: false,
  },
  Shopping: {
    query: "shopping market bazaar handicraft mall",
    terms: ["shopping", "market", "bazaar", "mall", "handicraft"],
    sunrise: false,
    sunset: false,
    nightlife: false,
    shopping: true,
  },
  Spiritual: {
    query: "temple monastery shrine spiritual site",
    terms: ["temple", "monastery", "shrine", "spiritual"],
    sunrise: true,
    sunset: false,
    nightlife: false,
    shopping: false,
  },
  Beaches: {
    query: "beach coast island waterfront",
    terms: ["beach", "coast", "island", "waterfront"],
    sunrise: true,
    sunset: true,
    nightlife: false,
    shopping: false,
  },
  Photography: {
    query: "viewpoint scenic spot photo walk",
    terms: ["viewpoint", "scenic", "photo"],
    sunrise: true,
    sunset: true,
    nightlife: false,
    shopping: false,
  },
  Fitness: {
    query: "park promenade walking trail fitness",
    terms: ["park", "trail", "promenade"],
    sunrise: true,
    sunset: false,
    nightlife: false,
    shopping: false,
  },
  Music: {
    query: "live music venue cultural show concert",
    terms: ["music", "concert", "show"],
    sunrise: false,
    sunset: false,
    nightlife: true,
    shopping: false,
  },
  Festivals: {
    query: "festival fair cultural event",
    terms: ["festival", "fair", "event"],
    sunrise: false,
    sunset: false,
    nightlife: true,
    shopping: false,
  },
  Offbeat: {
    query: "offbeat hidden gem local neighbourhood",
    terms: ["neighbourhood", "local", "market"],
    sunrise: false,
    sunset: true,
    nightlife: false,
    shopping: false,
  },
};

const FREE_TEXT_SIGNALS: { pattern: RegExp; interest: InterestKey }[] = [
  { pattern: /\b(sunrise|sunset|hike|trek|beach|hill|lake|viewpoint|photography)\b/i, interest: "Photography" },
  { pattern: /\b(shopping|shop|market|bazaar|bazar|souvenir|handicraft|mall)\b/i, interest: "Shopping" },
  { pattern: /\b(party|parties|bar|bars|pub|pubs|club|clubs|nightlife|clubbing)\b/i, interest: "Nightlife" },
  { pattern: /\b(food|foodie|eat|cuisine|street food|thali|dish)\b/i, interest: "Food" },
  { pattern: /\b(temple|spiritual|aarti|monastery|pilgrim)\b/i, interest: "Spiritual" },
  { pattern: /\b(history|historic|heritage|fort|palace|museum)\b/i, interest: "History" },
  { pattern: /\b(wildlife|safari|jungle|birds)\b/i, interest: "Wildlife" },
  { pattern: /\b(festival|fest|fair|mela)\b/i, interest: "Festivals" },
];

/** Every interest the traveller chose, plus signals from their free text. */
export function resolveInterests(input: {
  interests?: string[] | null;
  freeText?: string | null;
}): InterestKey[] {
  const result = new Set<InterestKey>();
  for (const raw of input.interests ?? []) {
    if (raw in INTEREST_TERMS) result.add(raw as InterestKey);
  }

  const text = input.freeText ?? "";
  if (text.trim()) {
    for (const signal of FREE_TEXT_SIGNALS) {
      if (signal.pattern.test(text)) result.add(signal.interest);
    }
  }

  return [...result];
}

export function queryTermsFor(interests: InterestKey[]): string[] {
  const seen = new Set<string>();
  for (const interest of interests) {
    for (const term of INTEREST_TERMS[interest].terms) seen.add(term);
  }
  return [...seen];
}

export function travellerShapeFlags(interests: InterestKey[]): {
  sunrise: boolean;
  sunset: boolean;
  nightlife: boolean;
  shopping: boolean;
} {
  return {
    sunrise: interests.some((interest) => INTEREST_TERMS[interest].sunrise),
    sunset: interests.some((interest) => INTEREST_TERMS[interest].sunset),
    nightlife: interests.some((interest) => INTEREST_TERMS[interest].nightlife),
    shopping: interests.some((interest) => INTEREST_TERMS[interest].shopping),
  };
}
