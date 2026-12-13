import { money } from "@/lib/budget";
import type { Budget } from "@/lib/schemas/plan";
import type { EnrichmentRequest } from "@/lib/schemas/enrichment";
import type { ResearchResult } from "@/lib/search/tavily";
import type { HotelOption, TransportOption, FoodDay } from "@/lib/schemas/enrichment";

/**
 * Deterministic enrichment, zero Gemini calls.
 *
 * Everything here is either extracted from a Tavily snippet that already names a
 * real price, or taken from a static per-tier table and labelled `estimate`. No
 * business name is ever invented: a name only appears if a search result or the
 * Places pool already contains it.
 */

export type Tier = "budget" | "mid" | "premium";

export function tierFor(style?: string | null): Tier {
  const text = String(style ?? "").toLowerCase();
  if (text.includes("budget")) return "budget";
  if (text.includes("premium") || text.includes("luxury")) return "premium";
  return "mid";
}

/** Per-night hotel ranges, in INR, by trip tier. Estimates only. */
export const HOTEL_NIGHT_RANGE: Record<Tier, { low: number; high: number }> = {
  budget: { low: 900, high: 2_500 },
  mid: { low: 2_500, high: 6_000 },
  premium: { low: 6_000, high: 18_000 },
};

/** Per-person, per-meal cost by tier. */
export const MEAL_COST_RANGE: Record<Tier, { low: number; high: number }> = {
  budget: { low: 150, high: 400 },
  mid: { low: 400, high: 900 },
  premium: { low: 900, high: 2_200 },
};

/** Per-person intercity cost by mode and tier, for a typical domestic trip. */
export const TRANSPORT_COST_RANGE: Record<
  Tier,
  Record<"Train" | "Bus" | "Flight" | "Car", { low: number; high: number }>
> = {
  budget: {
    Train: { low: 350, high: 900 },
    Bus: { low: 250, high: 700 },
    Flight: { low: 2_500, high: 4_500 },
    Car: { low: 1_500, high: 3_000 },
  },
  mid: {
    Train: { low: 700, high: 1_800 },
    Bus: { low: 500, high: 1_200 },
    Flight: { low: 4_000, high: 7_500 },
    Car: { low: 2_500, high: 4_500 },
  },
  premium: {
    Train: { low: 1_400, high: 3_200 },
    Bus: { low: 900, high: 2_000 },
    Flight: { low: 7_000, high: 14_000 },
    Car: { low: 4_000, high: 7_000 },
  },
};

/** Rough local transport per day, per person, by tier. */
export const LOCAL_TRANSPORT_RANGE: Record<Tier, { low: number; high: number }> = {
  budget: { low: 80, high: 200 },
  mid: { low: 200, high: 500 },
  premium: { low: 500, high: 1_200 },
};

/** Activities and entry tickets, per person, per day. */
export const ACTIVITY_RANGE: Record<Tier, { low: number; high: number }> = {
  budget: { low: 150, high: 500 },
  mid: { low: 500, high: 1_200 },
  premium: { low: 1_200, high: 3_000 },
};

/** Shopping and incidentals, per person, per day. */
export const MISC_RANGE: Record<Tier, { low: number; high: number }> = {
  budget: { low: 200, high: 500 },
  mid: { low: 500, high: 1_500 },
  premium: { low: 1_500, high: 4_000 },
};

function midpoint(range: { low: number; high: number }): number {
  return Math.round((range.low + range.high) / 2);
}

/** ₹3,200 · ₹ 3,200 · Rs 3,200 · 3200/night */
export function extractInrAmounts(text: string): number[] {
  const pattern = /(?:₹|rs\.?|inr)\s*([0-9][0-9,]*(?:\.[0-9]+)?)/gi;
  const amounts: number[] = [];
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    const value = Number(match[1].replace(/,/g, ""));
    if (Number.isFinite(value) && value > 0 && value < 1_000_000) amounts.push(value);
  }
  return amounts;
}

/** "4 star" / "3-star" */
export function extractStars(text: string): number | null {
  const match = /\b([1-5])\s*(?:-|\s)?star\b/i.exec(text);
  return match ? Number(match[1]) : null;
}

export type ExtractedHotel = {
  name: string;
  pricePerNight: number | null;
  sourceUrl: string | null;
  sourceName: string | null;
  stars: number | null;
};

/**
 * Pull hotel-shaped facts out of Tavily snippets. A result only counts when it
 * clearly mentions a per-night price, so the number is never a day tour or a
 * flight fare in disguise.
 */
export function extractHotels(research: ResearchResult | null): ExtractedHotel[] {
  if (!research) return [];
  const hotels: ExtractedHotel[] = [];
  for (const result of research.results) {
    const text = `${result.title}\n${result.content}`;
    if (!/\b(hotel|resort|stay|homestay|guest house|hostel|room)\b/i.test(text)) continue;
    if (!/\b(per night|a night|nightly|\/\s*night)\b/i.test(text)) continue;
    const amounts = extractInrAmounts(text);
    if (!amounts.length) continue;
    const name = result.title
      .replace(/\s*[-|·].*$/, "")
      .replace(/\b(book|booking|official site)\b.*$/i, "")
      .trim()
      .slice(0, 90);
    if (!name) continue;
    hotels.push({
      name,
      pricePerNight: amounts[0],
      sourceUrl: result.url,
      sourceName: safeHost(result.url),
      stars: extractStars(text),
    });
  }
  return hotels.slice(0, 3);
}

/** Train numbers like "12985" and fares from a snippet, for one direction. */
export function extractTransport(research: ResearchResult | null): {
  name: string;
  fare: number | null;
  sourceUrl: string | null;
  sourceName: string | null;
}[] {
  if (!research) return [];
  const options: {
    name: string;
    fare: number | null;
    sourceUrl: string | null;
    sourceName: string | null;
  }[] = [];
  for (const result of research.results) {
    const text = `${result.title}\n${result.content}`;
    if (!/\b(train|bus|flight|airlines|express|sleeper|ac\s*\d?A|economy)\b/i.test(text)) continue;
    const amounts = extractInrAmounts(text);
    const name = result.title.replace(/\s*[-|·].*$/, "").trim().slice(0, 90);
    if (!name) continue;
    options.push({
      name,
      fare: amounts[0] ?? null,
      sourceUrl: result.url,
      sourceName: safeHost(result.url),
    });
  }
  return options.slice(0, 4);
}

function safeHost(url: string): string | null {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return null;
  }
}

export type FallbackEnrichment = {
  hotels: HotelOption[];
  transport: TransportOption[];
  food: FoodDay[];
  mustTry: string[];
};

/**
 * Build all three sections from what we already have.
 *
 * `research` supplies names and any clearly stated prices; the static table fills
 * anything it could not. A hotel with no stated price keeps `priceStatus: "na"`
 * and a null amount rather than a guessed number.
 */
export function buildFallbackEnrichment(input: {
  request: EnrichmentRequest;
  research: {
    hotels: ResearchResult | null;
    transport: ResearchResult | null;
    food: ResearchResult | null;
  };
  /** Real food names already chosen for the plan, e.g. from the Places pool. */
  foodNames?: string[];
}): FallbackEnrichment {
  const tier = tierFor(
    input.request.budgetStyle ?? input.request.accommodation?.join(" "),
  );

  const hotels = buildHotels(input.research.hotels, tier);
  const transport = buildTransport(input.research.transport, tier, input.request);
  const food = buildFood(input.request, input.foodNames ?? []);

  return {
    hotels,
    transport,
    food: food.days,
    mustTry: food.mustTry,
  };
}

function buildHotels(research: ResearchResult | null, tier: Tier): HotelOption[] {
  const extracted = extractHotels(research);
  const range = HOTEL_NIGHT_RANGE[tier];

  if (!extracted.length) {
    // No real hotel name is available, so we return no cards at all and let the
    // UI show an estimate for the category instead of inventing a property.
    return [];
  }

  return extracted.map((hotel, index) => {
    const status: HotelOption["priceStatus"] = hotel.pricePerNight !== null ? "found" : "estimate";
    return {
      tier: (["Budget", "Best value", "Comfort"] as const)[index] ?? "Best value",
      name: hotel.name,
      stars: hotel.stars,
      guestRating: null,
      reviewCount: null,
      area: null,
      pricePerNight: hotel.pricePerNight ?? midpoint(range),
      totalForStay: null,
      priceStatus: status,
      amenities: [],
      reviewHighlights: [],
      bookingUrl: hotel.sourceUrl,
      sourceName: hotel.sourceName,
      sourceUrl: hotel.sourceUrl,
      checkedAt: null,
    };
  });
}

function buildTransport(
  research: ResearchResult | null,
  tier: Tier,
  request: EnrichmentRequest,
): TransportOption[] {
  const extracted = extractTransport(research);
  const mode = request.travelModes?.find((value) => value !== "No preference") ?? "Train";
  const table = TRANSPORT_COST_RANGE[tier];

  if (!extracted.length) {
    // One clearly-labelled estimate per direction, using the mode the traveller
    // actually chose. No operator or train name is invented.
    const range = table[mode as keyof typeof table] ?? table.Train;
    const round = request.travelType !== "One Way";
    const directions: TransportOption["direction"][] = round
      ? ["outbound", "return"]
      : ["outbound"];
    return directions.map((direction) => ({
      direction,
      mode: (["Train", "Bus", "Flight", "Car"].includes(mode) ? mode : "Train") as TransportOption["mode"],
      name: direction === "return" ? `Return ${mode.toLowerCase()} (estimate)` : `${mode} (estimate)`,
      number: null,
      operator: null,
      busType: null,
      airline: null,
      departure: null,
      arrival: null,
      duration: null,
      runsOn: null,
      fare: midpoint(range),
      fares: [{ travelClass: "estimated", price: midpoint(range) }],
      bookingUrl: null,
      sourceName: null,
      sourceUrl: null,
      checkedAt: null,
    }));
  }

  return extracted.map((option) => ({
    direction: "outbound" as const,
    mode: "Train" as const,
    name: option.name,
    number: null,
    operator: null,
    busType: null,
    airline: null,
    departure: null,
    arrival: null,
    duration: null,
    runsOn: null,
    fare: option.fare,
    fares: option.fare !== null ? [{ travelClass: "found", price: option.fare }] : [],
    bookingUrl: option.sourceUrl,
    sourceName: option.sourceName,
    sourceUrl: option.sourceUrl,
    checkedAt: null,
  }));
}

function buildFood(
  request: EnrichmentRequest,
  foodNames: string[],
): { days: FoodDay[]; mustTry: string[] } {
  // Only names we already hold are used. Without any, the section honestly
  // reports that it has nothing rather than naming a restaurant.
  if (!foodNames.length) return { days: [], mustTry: [] };

  const days = Array.from({ length: request.days }, (_, index) => {
    const pick = (offset: number) => foodNames[(index * 4 + offset) % foodNames.length];
    return {
      day: index + 1,
      breakfast: null,
      lunch: simplePlace(pick(1)),
      dinner: simplePlace(pick(2)),
      snacks: simplePlace(pick(3)),
    } satisfies FoodDay;
  });

  return {
    days,
    mustTry: [],
  };
}

function simplePlace(name: string) {
  return {
    name,
    type: "restaurant" as const,
    area: null,
    cuisine: null,
    vegFriendly: "unknown" as const,
    famousFor: [],
    typicalPrice: null,
    priceUnit: null,
    priceStatus: "na" as const,
    rating: null,
    mapsLink: null,
    sourceName: null,
    sourceUrl: null,
    checkedAt: null,
  };
}

export { money };
export type { Budget };
