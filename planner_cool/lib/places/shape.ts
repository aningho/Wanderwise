import {
  describeAgeRule,
  getTripTargets,
  type TripTargets,
} from "@/lib/ai/trip-targets";
import { planShape } from "@/lib/itinerary/shape-deterministic";
import {
  resolveInterests,
  travellerShapeFlags,
} from "@/lib/itinerary/query-terms";
import {
  ARRIVAL_DEPARTURE_CAPACITY,
  MAX_EXTRAS_PER_DAY,
  clampShapeTouristCount,
} from "@/lib/places/request-plan";
import type { DayAvailability, DayExtra, DayShape, ExtraKind, TripShape } from "@/lib/places/types";

/**
 * The trip shape is a rule, not a model judgement.
 *
 * Pace fixes how many sights a day holds; availability fixes how much room the
 * arrival and departure days have; interests and free text decide which extras
 * belong there. `planShape` in lib/itinerary answers all of that without an LLM,
 * which removes a Gemini call from every plan.
 */

const DROP_ORDER: ExtraKind[] = [
  "mall",
  "market",
  "night_market",
  "sunset",
  "nightlife",
  "sunrise",
];
const SUNRISE_SUITABLE_INTERESTS = new Set([
  "Nature",
  "Beaches",
  "Photography",
  "Adventure",
  "Hiking",
]);

export type ShapeRequest = {
  destination: string;
  days: number;
  pace: string;
  interests: string[];
  ageGroups: string[];
  withKids: boolean;
  withSeniors: boolean;
  wantsNightlife: boolean;
  freeText: string;
  startDate?: string | null;
  endDate?: string | null;
  arrivalTime?: string | null;
  departureTime?: string | null;
  hasWeather?: boolean;
  hasSunriseData?: boolean;
  today: string;
};

export type ShapeResult = {
  shape: TripShape;
  usedFallback: boolean;
  notes: string;
};

function availabilityForDay(day: number, days: number): DayAvailability {
  if (days > 1 && day === 1) return "arrival";
  if (days > 1 && day === days) return "departure";
  return "full";
}

function touristCapacity(availability: DayAvailability, targets: TripTargets): number {
  if (availability !== "full") return ARRIVAL_DEPARTURE_CAPACITY;
  return targets.sights.perDay.max;
}

export function maxNightlifeExtras(days: number): number {
  return Math.floor(days / 2);
}
export function maxSunriseExtras(days: number): number {
  return Math.floor(days / 3);
}
export function maxSunsetExtras(days: number): number {
  return Math.floor(days / 2);
}

export function sunriseSuitable(input: ShapeRequest, targets: TripTargets): boolean {
  if (targets.pace === "Balanced" || targets.pace === "Packed") return true;
  if (input.interests.some((interest) => SUNRISE_SUITABLE_INTERESTS.has(interest))) {
    return true;
  }
  return /\b(sunrise|sunset|hike|trek|beach|hill|lake|viewpoint|photography)\b/i.test(
    input.freeText,
  );
}

function canUseNightlife(input: ShapeRequest, targets: TripTargets): boolean {
  if (targets.ageRule !== "adults") return false;
  if (input.wantsNightlife) return true;
  return /\b(friends?|couple|couples|honeymoon|party|bar|pub|club|nightlife|bachelore?tte)\b/i.test(
    input.freeText,
  );
}

function nightlifeIsFamilyOnly(input: ShapeRequest, targets: TripTargets): boolean {
  return targets.ageRule !== "adults";
}

function dedupeExtras(extras: DayExtra[]): DayExtra[] {
  const seen = new Set<ExtraKind>();
  return extras.filter((extra) => {
    if (seen.has(extra.kind)) return false;
    seen.add(extra.kind);
    return true;
  });
}

function wantsShopping(input: ShapeRequest): boolean {
  if (input.interests.includes("Shopping")) return true;
  return /\b(shopping|shop|market|bazaar|bazar|souvenir|handicraft|mall)\b/i.test(input.freeText);
}

/** Enforce the extras' limits on a shape, whatever produced it. */
export function clampTripShape(shape: TripShape, input: ShapeRequest): TripShape {
  const targets = getTripTargets({
    days: input.days,
    pace: input.pace,
    interests: input.interests,
    health: { ageGroups: input.ageGroups },
    extras: { withKids: input.withKids, withSeniors: input.withSeniors },
    specialInterests: input.freeText,
    uniqueTrip: input.freeText,
  });

  const days = Array.from({ length: input.days }, (_, index) => index + 1);
  const byDay = new Map(shape.days.map((day) => [day.day, day]));

  let nightlifeCount = 0;
  let sunriseCount = 0;
  let sunsetCount = 0;
  let sunriseUsed = false;
  let previousWasNightlife = false;
  const nightlifeLimit = maxNightlifeExtras(input.days);
  const sunriseLimit = maxSunriseExtras(input.days);
  const sunsetLimit = maxSunsetExtras(input.days);
  const familyOnly = nightlifeIsFamilyOnly(input, targets);
  const nightlifeAllowed = canUseNightlife(input, targets);
  const sunriseAllowed = sunriseSuitable(input, targets);
  const easyAccessOnly = targets.ageRule !== "adults";
  const sunriseCapacity = easyAccessOnly ? Math.min(sunriseLimit, 1) : sunriseLimit;

  const normalised: DayShape[] = [];

  for (const dayNumber of days) {
    const availability = availabilityForDay(dayNumber, input.days);
    const capacity = touristCapacity(availability, targets);
    const modelDay = byDay.get(dayNumber);
    let extras = dedupeExtras(modelDay?.extras ?? []).filter((extra) => {
      if (extra.kind === "nightlife") {
        if (familyOnly || !nightlifeAllowed || nightlifeCount >= nightlifeLimit) return false;
        if (availability === "arrival") return false;
        return true;
      }
      if (extra.kind === "family_night" || extra.kind === "night_market") {
        if (availability === "arrival" && extra.kind === "night_market") return false;
        return true;
      }
      if (extra.kind === "sunrise") {
        if (!sunriseAllowed || sunriseUsed || sunriseCount >= sunriseCapacity) return false;
        if (availability === "arrival") return false;
        if (previousWasNightlife) return false;
        return true;
      }
      if (extra.kind === "sunset") {
        return sunsetCount < sunsetLimit;
      }
      if (extra.kind === "mall" || extra.kind === "market") {
        return wantsShopping(input);
      }
      return false;
    });

    extras = extras.slice(0, MAX_EXTRAS_PER_DAY);

    let touristPlaces = clampShapeTouristCount(
      Math.max(0, Math.round(modelDay?.touristPlaces ?? 0)),
      extras.length,
      capacity,
    );

    while (extras.length > 0 && touristPlaces < 1) {
      const droppedKind =
        DROP_ORDER.find((kind) => extras.some((extra) => extra.kind === kind)) ?? null;
      if (!droppedKind) break;
      extras = extras.filter((extra) => extra.kind !== droppedKind);
      touristPlaces = clampShapeTouristCount(
        Math.max(1, Math.round(modelDay?.touristPlaces ?? 1)),
        extras.length,
        capacity,
      );
    }

    while (extras.length + touristPlaces > capacity) {
      const droppedKind =
        DROP_ORDER.find((kind) => extras.some((extra) => extra.kind === kind)) ?? null;
      if (!droppedKind) break;
      extras = extras.filter((extra) => extra.kind !== droppedKind);
    }

    if (touristPlaces < 1) touristPlaces = capacity - extras.length >= 1 ? 1 : 0;

    if (availability === "full") {
      const fillTarget = Math.max(1, capacity - extras.length);
      if (touristPlaces < fillTarget) touristPlaces = fillTarget;
    }

    for (const extra of extras) {
      if (extra.kind === "nightlife") nightlifeCount += 1;
      if (extra.kind === "sunrise") {
        sunriseCount += 1;
        sunriseUsed = true;
      }
      if (extra.kind === "sunset") sunsetCount += 1;
    }

    previousWasNightlife = extras.some((extra) => extra.kind === "nightlife");

    normalised.push({
      day: dayNumber,
      availability,
      touristPlaces,
      extras,
    });
  }

  return { days: normalised, notes: shape.notes };
}

export function deterministicShape(input: ShapeRequest): TripShape {
  const targets = getTripTargets({
    days: input.days,
    pace: input.pace,
    interests: input.interests,
    health: { ageGroups: input.ageGroups },
    extras: { withKids: input.withKids, withSeniors: input.withSeniors },
  });

  const interests = resolveInterests({ interests: input.interests, freeText: input.freeText });
  const flags = travellerShapeFlags(interests);
  const pace =
    input.pace === "Relaxed" || input.pace === "Packed" ? input.pace : "Balanced";

  const planned = planShape({
    days: input.days,
    pace,
    interests,
    wantsSunrise: flags.sunrise,
    wantsSunset: flags.sunset,
    wantsNightlife: input.wantsNightlife || flags.nightlife,
    wantsShopping: flags.shopping,
    easyAccessOnly: targets.ageRule !== "adults",
  });

  const days: DayShape[] = planned.map((day) => {
    const extras: DayExtra[] =
      targets.ageRule !== "adults"
        ? day.extras.map((kind) =>
            kind === "nightlife"
              ? { kind: "family_night" as ExtraKind, reason: "A family-friendly evening instead of a bar." }
              : extraFor(kind),
          )
        : day.extras.map(extraFor);

    return {
      day: day.day,
      availability: day.availability,
      touristPlaces: day.sights,
      extras,
    };
  });

  return { days, notes: "A day shape computed from your pace, interests and trip length." };
}

function extraFor(kind: "sunrise" | "sunset" | "nightlife" | "market"): DayExtra {
  switch (kind) {
    case "sunrise":
      return { kind, reason: "An early viewpoint fits the interests you chose." };
    case "sunset":
      return { kind, reason: "An evening viewpoint fits the interests you chose." };
    case "nightlife":
      return { kind, reason: "An evening out fits this trip's travellers." };
    case "market":
      return { kind, reason: "A market stop fits the shopping interest you chose." };
  }
}

/**
 * The shape itself is deterministic, but `usedFallback` keeps its old meaning:
 * true when this plan did not start from a live model at all (mock mode or no
 * key). The notes field then explains the simplification to the traveller.
 */
export async function generateTripShape(input: ShapeRequest): Promise<ShapeResult> {
  const shape = clampTripShape(deterministicShape(input), input);
  const offline = process.env.MOCK_AI === "true" || !process.env.GEMINI_API_KEY;
  return {
    shape,
    usedFallback: offline,
    notes: offline ? "A simple day-by-day shape was used for this trip." : shape.notes,
  };
}

export { describeAgeRule };
