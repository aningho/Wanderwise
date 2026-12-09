import type { InterestKey } from "@/lib/itinerary/query-terms";

/**
 * Static interest -> Google Places query terms.
 *
 * The shape of a trip is a rule, not a judgement call: pace sets how many
 * sights fit a day, availability sets how much room day 1 and the last day have,
 * and interests set what to search for. This module answers those questions
 * without an LLM, which removes one Gemini call from every plan.
 */

export type Pace = "Relaxed" | "Balanced" | "Packed";

export const SIGHTS_BY_PACE: Record<Pace, number> = {
  Relaxed: 2,
  Balanced: 3,
  Packed: 4,
};

export const ARRIVAL_DEPARTURE_SIGHTS = 2;
export const MAX_EXTRAS_PER_DAY = 1;

/** The most places one day should hold once extras are counted. */
export const DAY_CAPACITY: Record<Pace, number> = {
  Relaxed: 3,
  Balanced: 4,
  Packed: 5,
};

export type ShapeDayInput = {
  day: number;
  days: number;
  pace: Pace;
  interests: InterestKey[];
  /** Asks for a sunrise, a sunset, or an evening market/bar stop. */
  wantsSunrise: boolean;
  wantsSunset: boolean;
  wantsNightlife: boolean;
  wantsShopping: boolean;
  /** Under-18s or seniors: no bars, easier days. */
  easyAccessOnly: boolean;
};

export type PlannedDayShape = {
  day: number;
  availability: "full" | "arrival" | "departure";
  sights: number;
  extras: ("sunrise" | "sunset" | "nightlife" | "market")[];
};

export function availabilityFor(day: number, days: number): "full" | "arrival" | "departure" {
  if (days > 1 && day === 1) return "arrival";
  if (days > 1 && day === days) return "departure";
  return "full";
}

/**
 * The whole shape: how many sights each day gets and which extras belong there.
 *
 * Rules that used to live in a prompt:
 *  - a full day fits the pace's capacity; arrival and departure days fit one
 *  - sunrise at most once per three days, never on arrival day, never after a
 *    night stop
 *  - sunset at most once per two days
 *  - an evening stop (market or bar) only when it suits the traveller
 *  - a day never has zero sights; if an extra would crowd it out, drop the extra
 */
export function planShape(input: {
  days: number;
  pace: Pace;
  interests: InterestKey[];
  wantsSunrise: boolean;
  wantsSunset: boolean;
  wantsNightlife: boolean;
  wantsShopping: boolean;
  easyAccessOnly: boolean;
}): PlannedDayShape[] {
  const days = Math.max(1, Math.min(21, Math.round(input.days)));
  const sunriseLimit = Math.floor(days / 3);
  const sunsetLimit = Math.floor(days / 2);
  const nightLimit = input.easyAccessOnly ? 0 : Math.floor(days / 2);

  let sunriseUsed = 0;
  let sunsetUsed = 0;
  let nightUsed = 0;
  let shoppingUsed = 0;
  let previousWasEvening = false;

  return Array.from({ length: days }, (_, index) => {
    const day = index + 1;
    const availability = availabilityFor(day, days);
    const capacity =
      availability === "full" ? DAY_CAPACITY[input.pace] : ARRIVAL_DEPARTURE_SIGHTS + 1;

    const extras: PlannedDayShape["extras"] = [];

    if (
      availability === "full" &&
      input.wantsSunrise &&
      sunriseUsed < sunriseLimit &&
      !previousWasEvening
    ) {
      extras.push("sunrise");
      sunriseUsed += 1;
    }

    if (
      availability !== "arrival" &&
      input.wantsSunset &&
      sunsetUsed < sunsetLimit &&
      extras.length < MAX_EXTRAS_PER_DAY
    ) {
      extras.push("sunset");
      sunsetUsed += 1;
    }

    if (
      availability === "full" &&
      input.wantsNightlife &&
      nightUsed < nightLimit &&
      extras.length < MAX_EXTRAS_PER_DAY &&
      !extras.includes("sunrise")
    ) {
      extras.push("nightlife");
      nightUsed += 1;
    }

    if (
      input.wantsShopping &&
      shoppingUsed < 2 &&
      extras.length < MAX_EXTRAS_PER_DAY &&
      !extras.includes("sunrise") &&
      !extras.includes("nightlife")
    ) {
      extras.push("market");
      shoppingUsed += 1;
    }

    let sights =
      availability === "full" ? DAY_CAPACITY[input.pace] : ARRIVAL_DEPARTURE_SIGHTS;
    sights = Math.max(1, sights - extras.length);
    while (sights + extras.length > capacity && extras.length > 0) {
      extras.pop();
    }

    previousWasEvening = extras.includes("nightlife");

    return { day, availability, sights, extras };
  });
}

/** Extras use up a place slot, so the number of Google results follows the shape. */
export function totalSights(shape: PlannedDayShape[]): number {
  return shape.reduce((sum, day) => sum + day.sights, 0);
}
