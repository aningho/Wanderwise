import {
  foodRangeForDay,
  isArrivalDay,
  isDepartureDay,
  sightRangeForDay,
  type TripTargets,
} from "@/lib/ai/trip-targets";
import { money } from "@/lib/budget";
import type { DayPlan, ItineraryItem, TripPlan, TripPlanContent } from "@/lib/schemas/plan";

/**
 * Part 4: check a finished plan against its targets, then repair it.
 *
 * The rules are deliberately conservative:
 *  - food and sights are counted per day
 *  - the same sight may not appear on two days
 *  - the same food place may not appear twice in one day or in back-to-back
 *    food slots, and at most twice in the whole trip
 *  - no bars, pubs or clubs when the age rule forbids them
 *
 * The repair step is deterministic. It never invents a restaurant or sight
 * name: a missing food slot becomes a "local dish stop" and a missing sight
 * becomes a plainly-marked local option, both tagged with the existing tag
 * style.
 */

export const FOOD_TYPES: ItineraryItem["type"][] = ["food"];

const NIGHTLIFE_NAME =
  /\b(bar|bars|pub|pubs|club|clubs|nightclub|night club|discotheque|brewery|breweries|shisha|hookah|casino|rave)\b/i;
const SAFE_NIGHT_OPTION =
  /\b(night market|light show|aarti|dessert|cafe|café|cultural show|night walk|night bazaar|food street|promenade|evening walk|lakeside)\b/i;

export type DayCount = {
  day: number;
  foodStops: number;
  sights: number;
  sunriseItems: number;
  lateNightItems: number;
  foodMinimum: number;
  foodTarget: number;
  sightMinimum: number;
  sightMax: number;
};

export type CountsReport = {
  days: DayCount[];
  totalFood: number;
  foodTarget: number;
  totalSights: number;
  sunriseItems: number;
  sunriseAllowed: number;
  lateNightItems: number;
  lateNightAllowed: number;
  /** Food places used more than twice, or twice in one day, or back to back. */
  repeatViolations: string[];
  /** Bars/pubs/clubs found where the age rule forbids them. */
  ageViolations: string[];
  /** Sights used on more than one day. */
  repeatedSights: string[];
  /** Shortfalls written exactly as a repair instruction. */
  gaps: string[];
  ok: boolean;
};

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Strip meal prefixes like "Lunch: " so the place name matches across days. */
export function foodPlaceKey(place: string): string {
  return normalizeText(
    place.replace(/^\s*(breakfast|lunch|dinner|tea|snack|snacks|brunch|meal)\s*[:·-]\s*/i, ""),
  );
}

/**
 * Nightlife detection uses the place name only. A tip can mention a bar as a
 * warning ("avoid the bar crowd"), so reading tips would flag family stops by
 * mistake. The place name is the honest signal for what a stop actually is.
 */
export function looksLikeNightlife(item: ItineraryItem): boolean {
  return NIGHTLIFE_NAME.test(item.place ?? "");
}

export function isSunriseItem(item: ItineraryItem): boolean {
  if (/\boptional\b/i.test(item.tip ?? "") && /\bsunrise\b/i.test(`${item.place} ${item.tip}`)) {
    return true;
  }
  if (/\bsunrise\b/i.test(item.place)) return true;
  // Anything scheduled before 06:30 that is not transport counts as a sunrise
  // stop for the one-per-three-days rule.
  const match = /^(\d{1,2}):(\d{2})$/.exec(item.startTime.trim());
  if (!match) return false;
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  return item.type === "attraction" && minutes <= 6 * 60 + 30;
}

/** An evening item that runs late (ends near midnight or later). */
export function isLateNightItem(item: ItineraryItem): boolean {
  if (item.type === "food" || item.type === "rest" || item.type === "attraction") {
    const match = /^(\d{1,2}):(\d{2})$/.exec(item.endTime.trim());
    if (match && Number(match[1]) * 60 + Number(match[2]) >= 23 * 60) return true;
  }
  return /\blate night|late-night\b/i.test(`${item.place} ${item.tip}`);
}

function countSightsIn(day: DayPlan): number {
  return day.items.filter((item) => item.type === "attraction").length;
}

function countFoodIn(day: DayPlan): number {
  return day.items.filter((item) => item.type === "food").length;
}

/**
 * Count everything relevant and return the exact gaps. This does not change
 * the plan.
 */
export function validateTripCounts(
  plan: Pick<TripPlanContent, "days"> | Pick<TripPlan, "days">,
  targets: TripTargets,
): CountsReport {
  const days = plan.days ?? [];
  const totalDays = targets.days;
  const dayCounts: DayCount[] = [];

  const foodUsage = new Map<string, number>();
  const sightUsage = new Map<string, number[]>();
  const repeatViolations: string[] = [];
  const ageViolations: string[] = [];
  const gaps: string[] = [];
  let sunriseItems = 0;
  let lateNightItems = 0;

  for (const day of days) {
    const range = foodRangeForDay(targets, day.day);
    const sightRange = sightRangeForDay(targets, day.day);
    const food = day.items.filter((item) => item.type === "food");
    const sightItems = day.items.filter((item) => item.type === "attraction");
    const daySunrise = sightItems.filter(isSunriseItem).length;
    const dayLateNight = day.items.filter(isLateNightItem).length;

    sunriseItems += daySunrise;
    lateNightItems += dayLateNight;

    let previousFood: string | null = null;
    const seenToday = new Set<string>();
    for (const item of food) {
      const key = foodPlaceKey(item.place);
      if (!key) continue;
      foodUsage.set(key, (foodUsage.get(key) ?? 0) + 1);

      if (seenToday.has(key)) {
        repeatViolations.push(`Day ${day.day}: "${item.place}" appears twice in one day.`);
      }
      if (previousFood === key) {
        repeatViolations.push(`Day ${day.day}: "${item.place}" repeats in back-to-back food slots.`);
      }
      seenToday.add(key);
      previousFood = key;
    }

    for (const item of sightItems) {
      const key = foodPlaceKey(item.place);
      if (!key) continue;
      const used = sightUsage.get(key) ?? [];
      used.push(day.day);
      sightUsage.set(key, used);
    }

    if (food.length < range.minimum) {
      gaps.push(
        `Day ${day.day} has ${food.length} food stop${food.length === 1 ? "" : "s"} (minimum ${range.minimum}); add ${range.minimum - food.length} more near ${day.title}.`,
      );
    }
    if (sightItems.length < sightRange.min) {
      gaps.push(
        `Day ${day.day} has ${sightItems.length} place${sightItems.length === 1 ? "" : "s"} to visit (target ${sightRange.min}–${sightRange.max}); add ${sightRange.min - sightItems.length} nearby non-food stop${sightRange.min - sightItems.length === 1 ? "" : "s"}.`,
      );
    }

    if (targets.ageRule !== "adults") {
      for (const item of day.items) {
        if (looksLikeNightlife(item) && !SAFE_NIGHT_OPTION.test(item.place)) {
          ageViolations.push(
            `Day ${day.day}: "${item.place}" is a bar/pub/club but the age rule (${targets.ageRule}) forbids it.`,
          );
        }
      }
    }

    dayCounts.push({
      day: day.day,
      foodStops: food.length,
      sights: sightItems.length,
      sunriseItems: daySunrise,
      lateNightItems: dayLateNight,
      foodMinimum: range.minimum,
      foodTarget: range.target,
      sightMinimum: sightRange.min,
      sightMax: sightRange.max,
    });
  }

  for (const [key, usedDays] of sightUsage.entries()) {
    const unique = Array.from(new Set(usedDays));
    if (unique.length > 1) {
      gaps.push(`"${key}" is scheduled on days ${unique.join(" and ")}; use it once and pick another place.`);
    }
  }

  for (const [key, count] of foodUsage.entries()) {
    if (count > 2) {
      repeatViolations.push(`"${key}" appears ${count} times in the trip (maximum 2).`);
    }
  }

  if (sunriseItems > targets.sunrise.maxCount) {
    gaps.push(
      `There are ${sunriseItems} sunrise items; the maximum is ${targets.sunrise.maxCount}.`,
    );
  }
  if (lateNightItems > targets.lateNight.maxCount) {
    gaps.push(
      `There are ${lateNightItems} late-night items; the maximum is ${targets.lateNight.maxCount}.`,
    );
  }

  // A plan with no days at all is always a gap.
  if (!days.length) {
    gaps.push(`The plan has no days; it must have exactly ${totalDays}.`);
  }

  return {
    days: dayCounts,
    totalFood: dayCounts.reduce((sum, day) => sum + day.foodStops, 0),
    foodTarget: targets.food.target,
    totalSights: dayCounts.reduce((sum, day) => sum + day.sights, 0),
    sunriseItems,
    sunriseAllowed: targets.sunrise.maxCount,
    lateNightItems,
    lateNightAllowed: targets.lateNight.maxCount,
    repeatViolations,
    ageViolations,
    repeatedSights: Array.from(sightUsage.entries())
      .filter(([, used]) => new Set(used).size > 1)
      .map(([key]) => key),
    gaps,
    ok:
      gaps.length === 0 &&
      repeatViolations.length === 0 &&
      ageViolations.length === 0,
  };
}

/** Short gap list for the single repair call to the model. */
export function gapInstructions(report: CountsReport): string[] {
  return [...report.gaps, ...report.repeatViolations, ...report.ageViolations];
}

// ---------------------------------------------------------------------------
// Deterministic repair
// ---------------------------------------------------------------------------

const SLOT_TIMES: Record<number, { start: string; end: string; label: string }> = {
  0: { start: "08:00", end: "09:00", label: "Breakfast" },
  1: { start: "13:00", end: "14:00", label: "Lunch" },
  2: { start: "17:00", end: "17:45", label: "Tea or snack" },
  3: { start: "20:00", end: "21:15", label: "Dinner" },
};

/** Fallback sight slots, used in order, so added places never share a time. */
const SIGHT_SLOTS = [
  { start: "09:30", end: "10:30" },
  { start: "11:15", end: "12:15" },
  { start: "15:00", end: "16:00" },
  { start: "16:30", end: "17:30" },
  { start: "18:00", end: "19:00" },
];

/** Different fallback sights, so two added places are never the same stop. */
const LOCAL_SIGHT_KINDS = [
  "Neighbourhood walk and local market",
  "Nearby viewpoint or lakefront",
  "Local craft or produce market",
  "Short heritage walk through the old lanes",
  "City park and a quiet cafe street",
];

function slotForIndex(index: number) {
  return SLOT_TIMES[Math.min(index, 3)];
}

function sightSlotForIndex(index: number) {
  return SIGHT_SLOTS[index % SIGHT_SLOTS.length];
}

function dayWindowItems(day: DayPlan): ItineraryItem[] {
  return [...day.items].sort((a, b) => a.startTime.localeCompare(b.startTime));
}

/**
 * Build a "local dish stop". No business name is invented: the entry names a
 * real local dish and a real area, which is safe to show.
 */
export function localDishStop(input: {
  day: number;
  index: number;
  area: string;
  dish: string;
  destination: string;
}): ItineraryItem {
  const slot = slotForIndex(input.index);
  return {
    id: `local-dish-d${input.day}-${input.index + 1}`,
    startTime: slot.start,
    endTime: slot.end,
    place: `Try ${input.dish} around ${input.area}`,
    type: "food",
    lat: null,
    lng: null,
    travelTimeToNext: null,
    transportMode: null,
    cost: money(350),
    tip: `${slot.label}: a local dish stop, not a confirmed restaurant. Ask locals for a favourite stall.`,
    alternatives: [],
  };
}

/** A plainly-marked local option when a day is short of non-food places. */
export function localSightStop(input: {
  day: number;
  index: number;
  area: string;
}): ItineraryItem {
  const slot = sightSlotForIndex(input.index);
  const kind = LOCAL_SIGHT_KINDS[input.index % LOCAL_SIGHT_KINDS.length];
  return {
    id: `local-place-d${input.day}-${input.index + 1}`,
    startTime: slot.start,
    endTime: slot.end,
    place: `${kind} around ${input.area}`,
    type: "attraction",
    lat: null,
    lng: null,
    travelTimeToNext: null,
    transportMode: "Walking",
    cost: money(0),
    tip: "An easy local option with no fixed ticket. Confirm opening hours and ask your stay for the safest walking route.",
    alternatives: [],
  };
}

/** A family-friendly evening option, used when the age rule forbids bars. */
export function familyNightStop(input: {
  day: number;
  area: string;
}): ItineraryItem {
  return {
    id: `family-evening-d${input.day}`,
    startTime: "19:30",
    endTime: "21:00",
    place: `Family-friendly evening: night market or cultural show near ${input.area}`,
    type: "attraction",
    lat: null,
    lng: null,
    travelTimeToNext: null,
    transportMode: "Walking",
    cost: money(0),
    tip: "A family-friendly evening instead of a bar. Check the show time locally and keep the return trip short.",
    alternatives: [],
  };
}

function planArea(plan: Pick<TripPlanContent, "destination">, day: DayPlan): string {
  return plan.destination.region || plan.destination.name || day.title;
}

/**
 * Fill every remaining gap without inventing a business. Sights are not
 * duplicated across days and food respects the repeat rules as far as the
 * generated plan allows.
 */
export function fillTripGaps(
  content: TripPlanContent,
  targets: TripTargets,
): TripPlanContent {
  const dishes =
    content.food?.perDay
      ?.flatMap((day) => day.mustTry ?? [])
      .map((dish) => dish.trim())
      .filter(Boolean) ?? [];
  const dishPool = dishes.length
    ? dishes
    : ["a local breakfast", "a local thali", "a regional snack", "a local sweet"];

  // Keep track of every food place key used so far, across the whole trip.
  const usedFoodNames = new Set<string>();
  const usedDishes = new Set<string>();
  // Sights must never repeat on two days, so the same set spans the trip.
  const usedSightNames = new Set<string>();

  const days = (content.days ?? []).map((day) => {
    const area = planArea(content, day);
    const foodRange = foodRangeForDay(targets, day.day);
    const sightRange = sightRangeForDay(targets, day.day);

    let items = dayWindowItems(day);

    // 1) Replace forbidden nightlife with a family option.
    if (targets.ageRule !== "adults") {
      items = items.map((item) =>
        looksLikeNightlife(item) && !SAFE_NIGHT_OPTION.test(item.place)
          ? familyNightStop({ day: day.day, area })
          : item,
      );
    }

    for (const item of items) {
      if (item.type === "food") usedFoodNames.add(foodPlaceKey(item.place));
    }
    for (const item of items) {
      if (item.type === "attraction") usedSightNames.add(foodPlaceKey(item.place));
    }

    // 2) Fill missing food slots with local dish stops. Each stop uses a dish
    // that has not been used yet in this trip, so the fill never breaks the
    // repeat rules it is trying to satisfy.
    let foodCount = items.filter((item) => item.type === "food").length;
    let foodIndex = 0;
    while (foodCount < foodRange.minimum && foodIndex < 30) {
      const dish =
        dishPool.find((candidate) => !usedDishes.has(candidate)) ??
        `${dishPool[foodIndex % dishPool.length]} special`;

      const stop = localDishStop({
        day: day.day,
        index: foodIndex,
        area,
        dish,
        destination: content.destination.name,
      });

      const key = foodPlaceKey(stop.place);
      if (!usedFoodNames.has(key)) {
        items.push(stop);
        usedFoodNames.add(key);
        usedDishes.add(dish);
      }

      foodCount += 1;
      foodIndex += 1;
    }

    // 3) Fill missing sights with distinct, clearly-marked local options. A
    // name already used on any day is never reused.
    let sightsToday = items.filter((item) => item.type === "attraction").length;
    let sightIndex = 0;
    while (sightsToday < sightRange.min && sightIndex < 30) {
      const stop = localSightStop({ day: day.day, index: sightIndex, area });
      const key = foodPlaceKey(stop.place);
      if (!usedSightNames.has(key)) {
        items.push(stop);
        usedSightNames.add(key);
        sightsToday += 1;
      }
      sightIndex += 1;
    }

    items = items.sort((a, b) => a.startTime.localeCompare(b.startTime));

    return {
      ...day,
      items,
      summary: day.summary,
    };
  });

  return {
    ...content,
    days,
    facts: {
      ...content.facts,
      days: days.length,
    },
  };
}

/**
 * The one repair loop:
 *  1. validate
 *  2. if there are gaps, ask the model once (caller does the call)
 *  3. validate again
 *  4. fill whatever is still missing deterministically
 *
 * The model call is passed in so this stays pure and testable.
 */
export async function repairTripContent(input: {
  content: TripPlanContent;
  targets: TripTargets;
  repair: (gaps: string[], content: TripPlanContent) => Promise<TripPlanContent | null>;
}): Promise<{ content: TripPlanContent; repairedByModel: boolean; report: CountsReport }> {
  const firstReport = validateTripCounts(input.content, input.targets);
  if (firstReport.ok) {
    return { content: input.content, repairedByModel: false, report: firstReport };
  }

  let candidate = input.content;
  let repairedByModel = false;
  const instructions = gapInstructions(firstReport);

  if (instructions.length) {
    try {
      const modelResult = await input.repair(instructions, input.content);
      if (modelResult) {
        candidate = modelResult;
        repairedByModel = true;
      }
    } catch {
      // A failed repair call is not fatal: the deterministic fill still runs.
      repairedByModel = false;
    }
  }

  const afterModel = validateTripCounts(candidate, input.targets);
  if (afterModel.ok) {
    return { content: candidate, repairedByModel, report: afterModel };
  }

  const filled = fillTripGaps(candidate, input.targets);
  const finalReport = validateTripCounts(filled, input.targets);
  return { content: filled, repairedByModel, report: finalReport };
}

export { isArrivalDay, isDepartureDay, countSightsIn, countFoodIn };
