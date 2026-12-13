import type { PlannedDay } from "@/lib/places/types";
import type { TripTargets } from "@/lib/ai/trip-targets";
import { visitMinutesFor } from "@/lib/routing/config";

/**
 * The compact input for the one itinerary call.
 *
 * Short keys, only what the model needs to write text, no raw Places payloads
 * and no repeated instructions per day. Measured on a 4-day trip this is a few
 * hundred tokens instead of several thousand, which matters because the free
 * tier limits requests per day and also meters tokens per minute.
 */

export type CompactStop = {
  id: string;
  name: string;
  kind: "sight" | "food" | "extra";
  /** Free-text type, e.g. "museum". Omitted when unknown. */
  type?: string;
  visitMin: number;
  opens?: string;
  closes?: string;
  /** A tag such as "generic", "nightlife" or "sunrise". */
  tag?: string;
  /** Driving minutes to the next stop, when known. */
  travelToNextMin?: number;
  tier?: "anchor" | "gem";
  rating?: number;
  reviews?: number;
};

export type CompactDay = {
  day: number;
  date: string | null;
  availability: "full" | "arrival" | "departure";
  stops: CompactStop[];
};

export type CompactTripInput = {
  days: CompactDay[];
  interests: string[];
  pace: string;
  ageRule: string;
  notes: string[];
};

/** Trim a weekday description to "09:00-17:00" when it follows a known shape. */
function shortHours(lines?: string[] | null): { opens?: string; closes?: string } {
  if (!lines?.length) return {};
  const match = /(\d{1,2}(?::\d{2})?\s*(?:AM|PM)?)\s*[–\-—]\s*(\d{1,2}(?::\d{2})?\s*(?:AM|PM)?)/i.exec(
    lines.find((line) => /\d/.test(line)) ?? "",
  );
  if (!match) return {};
  return { opens: match[1], closes: match[2] };
}

function plural(value: number, one: string, many: string): string {
  return `${value} ${value === 1 ? one : many}`;
}

/**
 * Build the compact payload. `travelByDay` carries the routed hop minutes, which
 * the model is told never to change.
 */
export function compactTripInput(input: {
  plannedDays: PlannedDay[];
  targets: TripTargets;
  interests: string[];
  travelByDay?: Map<number, { from: string; to: string; minutes: number }[]>;
  dates?: Map<number, string | null>;
  notes?: string[];
}): CompactTripInput {
  const days: CompactDay[] = input.plannedDays.map((day) => {
    const hops = input.travelByDay?.get(day.day) ?? [];
    const hopByFrom = new Map(hops.map((hop) => [hop.from, hop.minutes]));

    const stops: CompactStop[] = [];

    for (const place of day.places) {
      const hours = shortHours(place.openingHours);
      const travel = hopByFrom.get(place.placeId);
      stops.push({
        id: place.placeId,
        name: place.name,
        kind: "sight",
        ...(place.primaryType ? { type: place.primaryType } : {}),
        visitMin: visitMinutesFor({
          name: place.name,
          types: place.types,
          primaryType: place.primaryType,
        }),
        ...hours,
        ...(travel ? { travelToNextMin: travel } : {}),
        ...(place.tier ? { tier: place.tier } : {}),
        ...(place.rating !== null ? { rating: place.rating } : {}),
        ...(place.reviewsCount !== null ? { reviews: place.reviewsCount } : {}),
      });
    }

    for (const extra of day.extras) {
      // `ResolvedExtra.place` is the public shape (no hours). The pool item the
      // routing layer resolved lives on the planned day, so read hours there.
      const poolItem = extra.place
        ? day.places.find((place) => place.placeId === extra.place?.placeId)
        : undefined;
      const hours = shortHours(poolItem?.openingHours);
      stops.push({
        id: extra.place?.placeId ?? `extra-${day.day}-${extra.kind}`,
        name: extra.name,
        kind: "extra",
        visitMin: visitMinutesFor({ name: extra.name, extraKind: extra.kind }),
        ...hours,
        tag: extra.generic ? "generic" : extra.kind,
      });
    }

    return {
      day: day.day,
      date: input.dates?.get(day.day) ?? null,
      availability: day.availability,
      stops,
    };
  });

  return {
    days,
    interests: input.interests.slice(0, 6),
    pace: input.targets.pace,
    ageRule: input.targets.ageRule,
    notes: [
      ...plural(input.targets.food.perFullDay, "meal slot", "meal slots") + " per full day.",
      input.targets.sunrise.allowed ? "One optional sunrise morning is allowed." : "",
      input.targets.lateNight.allowed ? "A late evening out is allowed." : "",
      ...(input.notes ?? []),
    ].filter(Boolean),
  };
}

/** A cheap token estimate for the TPM reservation: English JSON sits near chars/4. */
export function estimateCompactTokens(input: CompactTripInput): number {
  return Math.max(64, Math.ceil(JSON.stringify(input).length / 4));
}
