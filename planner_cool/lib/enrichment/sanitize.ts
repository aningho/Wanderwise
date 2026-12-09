import type {
  FoodDay,
  HotelOption,
  TransportOption,
} from "@/lib/schemas/enrichment";

/** Re-exported so callers can name the AI-facing shapes in signatures. */
export type { FoodDay, HotelOption, TransportOption };

/**
 * Per-section validation for the combined enrichment call.
 *
 * The model returns one object with three sections. Validating that object with
 * one strict schema meant a single missing `fare` discarded hotels AND food as
 * well, so the whole UI went empty. Each section is now unwrapped loosely and
 * each item is normalised and validated on its own: a bad hotel costs that hotel,
 * not the section.
 *
 * All normalisation lives here rather than in the zod schemas, because those are
 * converted to JSON Schema for Gemini and cannot use transforms.
 */

export type SectionStatus = "ready" | "partial" | "failed" | "degraded";

/**
 * The card shapes the UI and the routes consume. The sanitizer always fills
 * every field (a missing price becomes null, a missing list becomes []), so
 * callers never have to guard for `undefined`.
 */
export type CleanHotel = {
  tier: "Budget" | "Best value" | "Comfort";
  name: string;
  stars: number | null;
  guestRating: number | null;
  reviewCount: number | null;
  area: string | null;
  pricePerNight: number | null;
  totalForStay: number | null;
  priceStatus: "found" | "estimate" | "na";
  amenities: string[];
  reviewHighlights: string[];
  bookingUrl: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  checkedAt: string | null;
  mmtHotelId?: string | null;
  taxesAndFees?: number | null;
  bookingUrlKind?: "hotel" | "search";
  priceSource?: "browser" | "search";
  ratingScale?: number | null;
  ratingLabel?: string | null;
};

export type CleanTransport = {
  direction: "outbound" | "return";
  mode: "Train" | "Bus" | "Flight";
  name: string;
  number: string | null;
  operator: string | null;
  busType: string | null;
  airline: string | null;
  departure: string | null;
  arrival: string | null;
  duration: string | null;
  runsOn: string | null;
  fare: number | null;
  fares: { travelClass: string; price: number | null }[];
  bookingUrl: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  checkedAt: string | null;
};

export type CleanFoodPlace = {
  name: string;
  type: string;
  area: string | null;
  cuisine: string | null;
  vegFriendly: "yes" | "no" | "unknown";
  famousFor: string[];
  typicalPrice: number | null;
  priceUnit: "per dish" | "per person" | "for two" | null;
  priceStatus: "found" | "estimate" | "na";
  rating: number | null;
  mapsLink: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  checkedAt: string | null;
};

export type CleanFoodDay = {
  day: number;
  breakfast: CleanFoodPlace | null;
  lunch: CleanFoodPlace | null;
  dinner: CleanFoodPlace | null;
  snacks: CleanFoodPlace | null;
};

export type SectionOutcome<T> = {
  status: SectionStatus;
  items: T[];
  /** First few problems, for the telemetry line and the UI note. */
  issues: string[];
};

export type SanitizedEnrichment = {
  hotels: SectionOutcome<CleanHotel>;
  transport: SectionOutcome<CleanTransport>;
  food: SectionOutcome<CleanFoodDay> & { mustTry: string[] };
  /** True when at least one section produced something usable. */
  usable: boolean;
};

type ZodIssueLike = { issues: { path: PropertyKey[]; message: string }[] };

function issuesOf(error: ZodIssueLike | undefined): string[] {
  if (!error) return [];
  return error.issues
    .slice(0, 3)
    .map((issue) => `${issue.path.map(String).join(".") || "root"}: ${issue.message}`);
}

/** "Found", "FOUND", "approx", "verified" -> the enum we store. */
export function normalisePriceStatus(value: unknown): "found" | "estimate" | "na" {
  const text = String(value ?? "").trim().toLowerCase();
  if (text === "found" || text === "verified") return "found";
  if (text === "estimate" || text === "approx" || text === "approximate") return "estimate";
  return "na";
}

function normaliseTier(value: unknown): HotelOption["tier"] {
  const text = String(value ?? "").trim().toLowerCase();
  if (text.startsWith("budget")) return "Budget";
  if (text.startsWith("comfort")) return "Comfort";
  return "Best value";
}

function normaliseMode(value: unknown): TransportOption["mode"] {
  const text = String(value ?? "").trim().toLowerCase();
  if (text.startsWith("bus")) return "Bus";
  if (text.startsWith("flight") || text.startsWith("plane") || text.startsWith("air")) {
    return "Flight";
  }
  return "Train";
}

/**
 * Enforce the honesty rules on one price:
 *  - found requires a number AND a source URL
 *  - estimate requires a number (the enum is the label)
 *  - na carries no number
 * Anything that cannot satisfy them becomes `na` with the number cleared, so the
 * UI prints "—" instead of an invented figure.
 */
export function enforcePriceRules(input: {
  amount: number | null | undefined;
  status: unknown;
  sourceUrl?: string | null;
}): { amount: number | null; status: "found" | "estimate" | "na" } {
  const amount = typeof input.amount === "number" && Number.isFinite(input.amount) ? input.amount : null;
  const status = normalisePriceStatus(input.status);
  if (amount === null || amount <= 0) return { amount: null, status: "na" };
  if (status === "found" && !input.sourceUrl) return { amount: null, status: "na" };
  return { amount, status };
}

/** Parse each item; drop only the ones that fail. */
function itemsOutcome<T>(list: unknown[], parse: (item: unknown) => T | null): SectionOutcome<T> {
  const items: T[] = [];
  for (const entry of list) {
    const parsed = parse(entry);
    if (parsed) items.push(parsed);
  }
  if (!items.length) return { status: "failed", items: [], issues: ["no usable items"] };
  return {
    status: items.length < list.length ? "partial" : "ready",
    items,
    issues: [],
  };
}

/**
 * A section's raw items, without validating them.
 *
 * Parsing the whole `{ options: [...] }` object first is what made one bad item
 * fatal: a strict schema rejects the array, so nothing was left to salvage.
 */
function looseItems(raw: unknown, keys: string[]): unknown[] | null {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object") {
    const row = raw as Record<string, unknown>;
    for (const key of keys) {
      const value = row[key];
      if (Array.isArray(value)) return value;
    }
  }
  return null;
}

function sanitizeHotels(raw: unknown): SectionOutcome<CleanHotel> {
  const list = looseItems(raw, ["options", "hotels", "items"]);
  if (!list) return { status: "failed", items: [], issues: ["no hotels object"] };
  if (!list.length) return { status: "failed", items: [], issues: ["no hotels returned"] };

  return itemsOutcome(list, (entry): CleanHotel | null => {
    if (!entry || typeof entry !== "object") return null;
    const row = entry as Record<string, unknown>;
    const name = String(row.name ?? "").trim();
    if (!name) return null;

    const price = enforcePriceRules({
      amount: typeof row.pricePerNight === "number" ? row.pricePerNight : null,
      status: row.priceStatus,
      sourceUrl: typeof row.sourceUrl === "string" ? row.sourceUrl : null,
    });
    const totalValue = typeof row.totalForStay === "number" ? row.totalForStay : null;

    return {
      tier: normaliseTier(row.tier),
      name,
      stars: typeof row.stars === "number" ? row.stars : null,
      guestRating: typeof row.guestRating === "number" ? row.guestRating : null,
      reviewCount: typeof row.reviewCount === "number" ? row.reviewCount : null,
      area: typeof row.area === "string" ? row.area : null,
      pricePerNight: price.amount,
      totalForStay: price.amount === null ? null : totalValue,
      priceStatus: price.status,
      amenities: stringArray(row.amenities).slice(0, 4),
      reviewHighlights: stringArray(row.reviewHighlights).slice(0, 3),
      bookingUrl: text(row.bookingUrl),
      sourceName: text(row.sourceName),
      sourceUrl: text(row.sourceUrl),
      checkedAt: text(row.checkedAt),
    };
  });
}

function sanitizeTransport(raw: unknown): SectionOutcome<CleanTransport> {
  const list = looseItems(raw, ["options", "transport", "items"]);
  if (!list) return { status: "failed", items: [], issues: ["no transport object"] };
  if (!list.length) return { status: "failed", items: [], issues: ["no transport returned"] };

  return itemsOutcome(list, (entry): CleanTransport | null => {
    if (!entry || typeof entry !== "object") return null;
    const row = entry as Record<string, unknown>;
    const name = String(row.name ?? "").trim();
    if (!name) return null;

    const fares = Array.isArray(row.fares)
      ? row.fares
          .map((fare) => (fare && typeof fare === "object" ? (fare as Record<string, unknown>) : null))
          .filter((fare): fare is Record<string, unknown> => fare !== null)
          .map((fare) => ({
            travelClass: String(fare.travelClass ?? ""),
            price: typeof fare.price === "number" ? fare.price : null,
          }))
          .filter((fare) => fare.travelClass)
      : [];

    const cheapest = fares
      .map((fare) => fare.price)
      .filter((price): price is number => typeof price === "number" && price > 0)
      .sort((a, b) => a - b)[0];

    const declaredFare = typeof row.fare === "number" ? row.fare : null;
    const price = enforcePriceRules({
      amount: declaredFare ?? cheapest ?? null,
      status: declaredFare !== null ? "found" : "estimate",
      sourceUrl: typeof row.sourceUrl === "string" ? row.sourceUrl : null,
    });

    return {
      direction: String(row.direction ?? "").trim().toLowerCase() === "return" ? "return" : "outbound",
      mode: normaliseMode(row.mode),
      name,
      number: text(row.number),
      operator: text(row.operator),
      busType: text(row.busType),
      airline: text(row.airline),
      departure: text(row.departure),
      arrival: text(row.arrival),
      duration: text(row.duration),
      runsOn: text(row.runsOn),
      fare: price.amount,
      fares,
      bookingUrl: text(row.bookingUrl),
      sourceName: text(row.sourceName),
      sourceUrl: text(row.sourceUrl),
      checkedAt: text(row.checkedAt),
    };
  });
}

function sanitizeFood(raw: unknown): SectionOutcome<CleanFoodDay> & { mustTry: string[] } {
  const list = looseItems(raw, ["days", "food", "items"]);
  const container = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const mustTry = stringArray(container.mustTry)
    .map((dish) => dish.trim())
    .filter(Boolean)
    .slice(0, 5);

  if (!list) {
    return { status: "failed", items: [], issues: ["no food object"], mustTry };
  }

  const outcome = itemsOutcome(list, (entry): CleanFoodDay | null => {
    if (!entry || typeof entry !== "object") return null;
    const row = entry as Record<string, unknown>;
    if (typeof row.day !== "number") return null;
    return {
      day: row.day,
      breakfast: cleanPlace(row.breakfast),
      lunch: cleanPlace(row.lunch),
      dinner: cleanPlace(row.dinner),
      snacks: cleanPlace(row.snacks),
    };
  });

  // A day with no meal slot at all is not useful on its own, but keep the shape
  // so the card can still show "no places found".
  return { ...outcome, mustTry };
}

function cleanPlace(value: unknown): CleanFoodPlace | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const name = String(row.name ?? "").trim();
  if (!name) return null;
  const typicalPrice =
    typeof row.typicalPrice === "number" && row.typicalPrice > 0 ? row.typicalPrice : null;
  const unit = String(row.priceUnit ?? "");
  return {
    name,
    type: String(row.type ?? "restaurant"),
    area: text(row.area),
    cuisine: text(row.cuisine),
    vegFriendly: ["yes", "no", "unknown"].includes(String(row.vegFriendly))
      ? (String(row.vegFriendly) as "yes" | "no" | "unknown")
      : "unknown",
    famousFor: stringArray(row.famousFor).slice(0, 4),
    typicalPrice,
    priceUnit:
      unit === "per dish" || unit === "per person" || unit === "for two"
        ? (unit as "per dish" | "per person" | "for two")
        : null,
    priceStatus: typicalPrice === null ? "na" : normalisePriceStatus(row.priceStatus),
    rating: typeof row.rating === "number" ? row.rating : null,
    mapsLink: text(row.mapsLink),
    sourceName: text(row.sourceName),
    sourceUrl: text(row.sourceUrl),
    checkedAt: text(row.checkedAt),
  };
}

function text(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value;
  if (typeof value === "number") return String(value);
  return null;
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((entry) => String(entry ?? "").trim()).filter(Boolean);
}

/** The whole answer, section by section. Never throws, never all-or-nothing. */
export function sanitizeCombined(raw: unknown): SanitizedEnrichment {
  const object = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const hotels = sanitizeHotels(object.hotels);
  const transport = sanitizeTransport(object.transport);
  const food = sanitizeFood(object.food);

  return {
    hotels,
    transport,
    food,
    usable: hotels.items.length > 0 || transport.items.length > 0 || food.items.length > 0,
  };
}

export type { ZodIssueLike };
export { issuesOf };
