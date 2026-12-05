/**
 * Trip length targets for Part 4.
 *
 * One place decides how many food stops and sights a trip should have, whether
 * a sunrise slot is allowed, and whether any nightlife is allowed at all. The
 * plan prompt, the food enrichment and the post-generation checks all read
 * from here so the rules cannot drift apart.
 */

export type Pace = "Relaxed" | "Balanced" | "Packed";
export type AgeRule = "kids" | "seniors" | "adults";

/**
 * The shape we need from a request. Both `TripRequest` (planner form) and
 * `EnrichmentRequest` (enrichment routes) can be passed in.
 */
export type TripTargetsInput = {
  days?: number | null;
  people?: number | null;
  pace?: string | null;
  interests?: string[] | null;
  health?: { ageGroups?: string[] | null } | null;
  extras?: { withKids?: boolean; withSeniors?: boolean } | null;
  specialInterests?: string | null;
  uniqueTrip?: string | null;
};

export type DayRange = { min: number; max: number };

export type TripTargets = {
  days: number;
  pace: Pace;
  ageRule: AgeRule;
  food: {
    /** Four meals/snacks on a full day. */
    perFullDay: number;
    /** Headline target: 4 × days (2 days = 8, 3 days = 12). */
    target: number;
    /** Hard floor on any day, including arrival and departure. */
    minimumPerDay: number;
    /**
     * Arrival and departure days have no fixed count: only the meal slots that
     * fit the real travel times should be kept, but never fewer than two.
     */
    arrivalDay: { minimum: number };
    departureDay: { minimum: number };
    /** Aim for ~30% more candidates than the target when searching. */
    candidateTarget: number;
    slots: string[];
  };
  sights: {
    perDay: DayRange;
    arrivalDeparture: DayRange;
    /** A full day must never have fewer than this many non-food items. */
    minimumPerFullDay: number;
    candidateTarget: number;
    dayTripMaxMinutes: number;
  };
  sunrise: {
    allowed: boolean;
    maxCount: number;
    time: string;
    reason: string;
  };
  lateNight: {
    allowed: boolean;
    maxCount: number;
    endBy: string;
    reason: string;
  };
};

const FULL_DAY_FOOD = 4;
const MIN_FOOD_PER_DAY = 2;
const SIGHTS_BY_PACE: Record<Pace, DayRange> = {
  Relaxed: { min: 2, max: 3 },
  Balanced: { min: 3, max: 4 },
  Packed: { min: 4, max: 5 },
};
const ARRIVAL_DEPARTURE_SIGHTS: DayRange = { min: 1, max: 2 };

function normalizePace(value?: string | null): Pace {
  return value === "Relaxed" || value === "Packed" ? value : "Balanced";
}

function clampDays(value?: number | null): number {
  const days = Math.round(value ?? 3);
  return Math.min(21, Math.max(1, Number.isFinite(days) ? days : 3));
}

function lower(value?: string | null): string {
  return (value ?? "").toLowerCase();
}

const NIGHTLIFE_TEXT =
  /\b(party|parties|bar|bars|pub|pubs|club|clubs|nightlife|night life|clubbing|brewery|breweries|live music|dj)\b/;
const COMPANY_TEXT = /\b(friends?|couple|couples|honeymoon|anniversary|buddies|girls trip|boys trip)\b/;

/** Is any traveller under 18, or is the trip marked "with kids"? */
export function hasKids(input: TripTargetsInput): boolean {
  if (input.extras?.withKids) return true;
  const ages = input.health?.ageGroups ?? [];
  return ages.includes("Under 12") || ages.includes("13–19") || ages.includes("13-19");
}

/** Is any traveller a senior? */
export function hasSeniors(input: TripTargetsInput): boolean {
  if (input.extras?.withSeniors) return true;
  return (input.health?.ageGroups ?? []).includes("60+");
}

/**
 * Kids are the strictest case, so they win in a mixed group. Seniors come
 * next, then plain adults.
 */
export function getAgeRule(input: TripTargetsInput): AgeRule {
  if (hasKids(input)) return "kids";
  if (hasSeniors(input)) return "seniors";
  return "adults";
}

function wantsSunrise(input: TripTargetsInput, pace: Pace): boolean {
  const interests = input.interests ?? [];
  const sunsetInterests = ["Nature", "Photography", "Adventure"];
  const interestFit = interests.some((interest) => sunsetInterests.includes(interest));
  const paceFit = pace === "Packed" || pace === "Balanced";
  return interestFit || paceFit;
}

function freeTextMentionsNightlife(input: TripTargetsInput): boolean {
  const text = `${input.specialInterests ?? ""} ${input.uniqueTrip ?? ""}`;
  return NIGHTLIFE_TEXT.test(lower(text)) || COMPANY_TEXT.test(lower(text));
}

/**
 * The targets for one trip. Everything here is a rule; it never claims a real
 * place exists. The prompt and the fallback fill use it, and the validator
 * checks the finished plan against it.
 */
export function getTripTargets(input: TripTargetsInput): TripTargets {
  const days = clampDays(input.days);
  const pace = normalizePace(input.pace);
  const ageRule = getAgeRule(input);
  const interests = input.interests ?? [];

  const foodTarget = days * FULL_DAY_FOOD;
  const foodCandidateTarget = Math.ceil(foodTarget * 1.3);

  const sights = SIGHTS_BY_PACE[pace];
  // About 30% more candidate places than the plan will use.
  const sightsCandidateTarget = Math.ceil(sights.max * days * 1.3);

  // At most one sunrise morning per three days. A 3-day trip gets one.
  const sunriseMax = Math.floor(days / 3);
  const sunriseInterest = wantsSunrise(input, pace);
  const sunriseAllowed = sunriseMax > 0 && sunriseInterest;
  const sunriseReason = !sunriseInterest
    ? "No sunrise interest or suitable pace selected."
    : sunriseMax === 0
      ? "Sunrise slots start at three days or more."
      : `At most one sunrise morning per three days (${sunriseMax} for this trip). Only where the destination has a real sunrise spot.`;

  // Nightlife needs adults AND a reason to include it.
  const adultsOnly = ageRule === "adults";
  const wantsNightlife =
    interests.includes("Nightlife") || freeTextMentionsNightlife(input);
  const lateNightMax = days >= 5 ? 2 : days >= 2 ? 1 : 0;
  const lateNightAllowed = adultsOnly && wantsNightlife && lateNightMax > 0;
  const lateNightReason = !adultsOnly
    ? ageRule === "kids"
      ? "Travellers include under-18s, so no bars, pubs or clubs. Family-friendly evenings only."
      : "Travellers include seniors, so quiet evenings only. No clubs."
    : !wantsNightlife
      ? "No nightlife interest and no nightlife wording in the notes."
      : lateNightMax === 0
        ? "Too short a trip for a late night."
        : `At most ${lateNightMax} late-night option${lateNightMax === 1 ? "" : "s"}, ending by about 00:00.`;

  return {
    days,
    pace,
    ageRule,
    food: {
      perFullDay: FULL_DAY_FOOD,
      target: foodTarget,
      minimumPerDay: MIN_FOOD_PER_DAY,
      arrivalDay: { minimum: MIN_FOOD_PER_DAY },
      departureDay: { minimum: MIN_FOOD_PER_DAY },
      candidateTarget: foodCandidateTarget,
      slots: ["Breakfast", "Lunch", "Tea or snack", "Dinner"],
    },
    sights: {
      perDay: sights,
      arrivalDeparture: ARRIVAL_DEPARTURE_SIGHTS,
      minimumPerFullDay: 2,
      candidateTarget: sightsCandidateTarget,
      dayTripMaxMinutes: 90,
    },
    sunrise: {
      allowed: sunriseAllowed,
      maxCount: sunriseAllowed ? sunriseMax : 0,
      time: "06:00",
      reason: sunriseReason,
    },
    lateNight: {
      allowed: lateNightAllowed,
      maxCount: lateNightAllowed ? lateNightMax : 0,
      endBy: "00:00",
      reason: lateNightReason,
    },
  };
}

/** Day 1 is the arrival day (except on a one-day trip). */
export function isArrivalDay(day: number, days: number): boolean {
  return days > 1 && day === 1;
}

/** The last day is the departure day. */
export function isDepartureDay(day: number, days: number): boolean {
  return days > 1 && day === days;
}

/** Food stop range for this specific day. */
export function foodRangeForDay(
  targets: TripTargets,
  day: number,
): { target: number; minimum: number } {
  // Arrival and departure days keep the slots that fit the real travel times.
  // There is no fixed target there, only the two-stop floor.
  if (isArrivalDay(day, targets.days)) {
    return { target: targets.food.arrivalDay.minimum, minimum: targets.food.arrivalDay.minimum };
  }
  if (isDepartureDay(day, targets.days)) {
    return {
      target: targets.food.departureDay.minimum,
      minimum: targets.food.departureDay.minimum,
    };
  }
  return { target: targets.food.perFullDay, minimum: targets.food.minimumPerDay };
}

/** Sights range for this specific day. */
export function sightRangeForDay(targets: TripTargets, day: number): DayRange {
  if (isArrivalDay(day, targets.days) || isDepartureDay(day, targets.days)) {
    return targets.sights.arrivalDeparture;
  }
  return targets.sights.perDay;
}

/**
 * A compact, human-readable version of the targets for the AI payload and for
 * the repair prompt. Keeping it as text means the model sees the actual
 * numbers instead of having to infer them.
 */
export function describeTargets(targets: TripTargets): string {
  const lines = [
    `Trip length: ${targets.days} day${targets.days === 1 ? "" : "s"}; pace: ${targets.pace}.`,
    `Food: ${targets.food.perFullDay} stops per full day (breakfast, lunch, tea or snack, dinner), ${targets.food.target} in total. Arrival and departure days should keep only the meal slots that fit the real travel times, but must always keep at least ${targets.food.minimumPerDay} food stops.`,
    `Places to visit: ${targets.sights.perDay.min}–${targets.sights.perDay.max} per full day; ${targets.sights.arrivalDeparture.min}–${targets.sights.arrivalDeparture.max} on arrival and departure days. Never fewer than ${targets.sights.minimumPerFullDay} non-food places on a full day.`,
    `Food variety: at least 70% of food stops must be different places; no place more than twice in the whole trip, never twice in one day, never in back-to-back food slots. Mark a repeat with the tag "repeat".`,
    `If real places run out, add a "local dish stop": a dish name plus a real area or market (for example "Try [local dish] around [area]"), no invented business name, price null or an estimate range, tagged "local-dish".`,
    `Sunrise: ${targets.sunrise.allowed ? `allowed on up to ${targets.sunrise.maxCount} morning${targets.sunrise.maxCount === 1 ? "" : "s"}, around ${targets.sunrise.time}. Never on the arrival day and never right after a late-night day. Only where the destination has a real sunrise spot. Mark it "Optional", then give a late breakfast and a lighter morning.` : targets.sunrise.reason}`,
    `Late night: ${targets.lateNight.allowed ? `allowed on up to ${targets.lateNight.maxCount} evening${targets.lateNight.maxCount === 1 ? "" : "s"}, ending by about ${targets.lateNight.endBy}.` : "not allowed for this trip."}`,
    `Age rule: ${describeAgeRule(targets.ageRule)}`,
    `A short nearby day trip must stay within about ${targets.sights.dayTripMaxMinutes} minutes each way and must be labelled clearly.`,
  ];
  return lines.join("\n");
}

/** The plain-language age rule used in prompts and notes. */
export function describeAgeRule(ageRule: AgeRule): string {
  if (ageRule === "kids") {
    return "under-18s are travelling, so NEVER suggest bars, pubs or clubs. Use family-friendly night options instead: night market, light show, evening aarti, dessert cafe, cultural show or night walk.";
  }
  if (ageRule === "seniors") {
    return "seniors are travelling, so keep evenings quiet: cultural show, lakeside walk or rooftop cafe. No clubs. Prefer easy access and seating.";
  }
  return 'adults only: bars, breweries, live music and lounges are allowed. Add the note "Entry needs ID. Legal drinking age differs by state, please check." Do not encourage drinking, and mention safe transport back at night.';
}
