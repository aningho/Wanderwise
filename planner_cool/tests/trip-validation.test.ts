import { describe, expect, it } from "vitest";

import { getTripTargets } from "@/lib/ai/trip-targets";
import {
  fillTripGaps,
  foodPlaceKey,
  gapInstructions,
  isLateNightItem,
  isSunriseItem,
  looksLikeNightlife,
  repairTripContent,
  validateTripCounts,
} from "@/lib/ai/trip-validation";
import { money } from "@/lib/budget";
import type {
  DayPlan,
  ItineraryItem,
  TripPlanContent,
} from "@/lib/schemas/plan";

let counter = 0;

function item(overrides: Partial<ItineraryItem> & { place: string }): ItineraryItem {
  counter += 1;
  return {
    id: `item-${counter}`,
    startTime: "10:00",
    endTime: "11:00",
    type: "attraction",
    lat: null,
    lng: null,
    travelTimeToNext: null,
    transportMode: null,
    cost: money(0),
    tip: "",
    alternatives: [],
    ...overrides,
  };
}

function food(place: string, startTime = "13:00", tip = ""): ItineraryItem {
  return item({ place, type: "food", startTime, endTime: "14:00", tip });
}

function day(number: number, items: ItineraryItem[]): DayPlan {
  return { day: number, date: null, title: `Day ${number}`, summary: "", items };
}

function content(days: DayPlan[]): TripPlanContent {
  return {
    days,
    destination: { name: "Goa", region: "Goa", country: "India" },
    facts: { days: days.length, travellers: 2 },
    food: { perDay: [], dietaryNotes: [] },
  } as unknown as TripPlanContent;
}

/** A day that exactly meets the Balanced full-day targets. */
function completeDay(number: number): DayPlan {
  return day(number, [
    food(`Breakfast ${number}`, "08:00"),
    item({ place: `Beach ${number}`, startTime: "10:00" }),
    item({ place: `Fort ${number}`, startTime: "11:30" }),
    food(`Lunch ${number}`, "13:00"),
    item({ place: `Market ${number}`, startTime: "15:00" }),
    food(`Snack ${number}`, "17:00"),
    food(`Dinner ${number}`, "20:00"),
  ]);
}

describe("validateTripCounts", () => {
  it("accepts a plan that meets its targets", () => {
    const targets = getTripTargets({ days: 2, pace: "Balanced" });
    const report = validateTripCounts(
      content([completeDay(1), completeDay(2)]),
      targets,
    );
    expect(report.days[0].foodStops).toBe(4);
    expect(report.totalFood).toBe(8);
    expect(report.repeatViolations).toEqual([]);
    expect(report.ageViolations).toEqual([]);
    expect(report.ok).toBe(true);
  });

  it("reports a day that is short of food and sights", () => {
    const targets = getTripTargets({ days: 2, pace: "Balanced" });
    const report = validateTripCounts(
      content([day(1, [food("Only place")]), completeDay(2)]),
      targets,
    );
    expect(report.ok).toBe(false);
    expect(gapInstructions(report).join(" ")).toMatch(/Day 1 has 1 food stop/);
    expect(gapInstructions(report).join(" ")).toMatch(/to visit/);
  });

  it("flags the same food place twice in one day", () => {
    const targets = getTripTargets({ days: 1, pace: "Relaxed" });
    const plan = day(1, [
      food("Cafe Sunrise", "08:00"),
      food("Cafe Sunrise", "13:00"),
      item({ place: "Beach", startTime: "10:00" }),
      item({ place: "Fort", startTime: "11:00" }),
    ]);
    const report = validateTripCounts(content([plan]), targets);
    expect(report.repeatViolations.join(" ")).toMatch(/twice in one day/);
  });

  it("flags back-to-back repeats", () => {
    const targets = getTripTargets({ days: 1, pace: "Relaxed" });
    const plan = day(1, [
      food("Cafe Sunrise", "08:00"),
      food("Cafe Sunrise", "09:30"),
      item({ place: "Beach", startTime: "11:00" }),
      item({ place: "Fort", startTime: "12:00" }),
    ]);
    const report = validateTripCounts(content([plan]), targets);
    expect(report.repeatViolations.join(" ")).toMatch(/back-to-back/);
  });

  it("flags a food place used three times across the trip", () => {
    const targets = getTripTargets({ days: 3, pace: "Relaxed" });
    const plan = content([
      day(1, [food("Cafe Sunrise", "08:00"), item({ place: "A" }), item({ place: "B" })]),
      day(2, [food("Cafe Sunrise", "13:00"), item({ place: "C" }), item({ place: "D" })]),
      day(3, [food("Cafe Sunrise", "20:00"), item({ place: "E" }), item({ place: "F" })]),
    ]);
    const report = validateTripCounts(plan, targets);
    expect(report.repeatViolations.join(" ")).toMatch(/appears 3 times/);
  });

  it("allows a place twice when it is not on the same day", () => {
    const targets = getTripTargets({ days: 2, pace: "Relaxed" });
    const plan = content([
      day(1, [food("Cafe Sunrise", "08:00"), item({ place: "A" }), item({ place: "B" })]),
      day(2, [food("Cafe Sunrise", "20:00"), item({ place: "C" }), item({ place: "D" })]),
    ]);
    const report = validateTripCounts(plan, targets);
    expect(report.repeatViolations).toEqual([]);
  });

  it("flags a sight repeated on two days", () => {
    const targets = getTripTargets({ days: 2, pace: "Relaxed" });
    const plan = content([
      day(1, [food("A", "08:00"), food("B", "13:00"), item({ place: "Dudhsagar Falls" }), item({ place: "X" })]),
      day(2, [food("C", "08:00"), food("D", "13:00"), item({ place: "Dudhsagar Falls" }), item({ place: "Y" })]),
    ]);
    const report = validateTripCounts(plan, targets);
    expect(report.repeatedSights).toContain("dudhsagar falls");
    expect(gapInstructions(report).join(" ")).toMatch(/scheduled on days 1 and 2/);
  });

  it("flags a bar for kids and for seniors", () => {
    const kidsTargets = getTripTargets({ days: 1, extras: { withKids: true } });
    const plan = day(1, [
      food("A", "08:00"),
      food("B", "13:00"),
      item({ place: "Club Tito's", startTime: "22:00", endTime: "23:30" }),
    ]);
    expect(validateTripCounts(content([plan]), kidsTargets).ageViolations.length).toBe(1);

    const seniorTargets = getTripTargets({ days: 1, extras: { withSeniors: true } });
    expect(
      validateTripCounts(content([plan]), seniorTargets).ageViolations.length,
    ).toBe(1);
  });

  it("does not flag a family-friendly night market for kids", () => {
    const targets = getTripTargets({ days: 1, extras: { withKids: true } });
    const plan = day(1, [
      food("A", "08:00"),
      food("B", "13:00"),
      item({ place: "Saturday night market", startTime: "19:00" }),
    ]);
    expect(validateTripCounts(content([plan]), targets).ageViolations).toEqual([]);
  });

  it("allows bars for adults", () => {
    const targets = getTripTargets({ days: 1, interests: ["Nightlife"] });
    const plan = day(1, [
      food("A", "08:00"),
      food("B", "13:00"),
      item({ place: "Club Tito's", startTime: "22:00", endTime: "23:30" }),
    ]);
    expect(validateTripCounts(content([plan]), targets).ageViolations).toEqual([]);
  });

  it("flags too many sunrise and late-night items", () => {
    const targets = getTripTargets({ days: 3, interests: ["Nature", "Nightlife"] });
    const plan = content([
      day(1, [
        food("A", "08:00"),
        food("B", "13:00"),
        item({ place: "Sunrise viewpoint", startTime: "06:00", tip: "Optional sunrise stop" }),
        item({ place: "Sunrise beach", startTime: "06:00", tip: "Optional sunrise stop" }),
      ]),
      day(2, [food("C", "08:00"), food("D", "13:00"), item({ place: "Fort" })]),
    ]);
    const report = validateTripCounts(plan, targets);
    expect(gapInstructions(report).join(" ")).toMatch(/sunrise items/);
  });

  it("reports a plan with no days", () => {
    const targets = getTripTargets({ days: 3 });
    expect(validateTripCounts({ days: [] }, targets).ok).toBe(false);
  });
});

describe("item classifiers", () => {
  it("detects nightlife from the venue name", () => {
    expect(looksLikeNightlife(item({ place: "Tito's Bar" }))).toBe(true);
    expect(looksLikeNightlife(item({ place: "Cafe Mambo" }))).toBe(false);
    // A warning in a tip must not turn a family stop into nightlife.
    expect(looksLikeNightlife(item({ place: "Beach", tip: "Avoid the bar crowd" }))).toBe(false);
    expect(looksLikeNightlife(item({ place: "Seafood restaurant" }))).toBe(false);
  });

  it("detects sunrise items by tik and by early start", () => {
    expect(isSunriseItem(item({ place: "Beach walk", tip: "Optional sunrise stop" }))).toBe(true);
    expect(isSunriseItem(item({ place: "Viewpoint", startTime: "06:00" }))).toBe(true);
    expect(isSunriseItem(item({ place: "Museum", startTime: "10:00" }))).toBe(false);
  });

  it("detects late-night items", () => {
    expect(isLateNightItem(item({ place: "Dinner", startTime: "21:00", endTime: "23:30" }))).toBe(
      true,
    );
    expect(isLateNightItem(item({ place: "Dinner", startTime: "19:00", endTime: "20:30" }))).toBe(
      false,
    );
  });

  it("strips meal prefixes when comparing food places", () => {
    expect(foodPlaceKey("Lunch: Vinayak Family Restaurant")).toBe(
      foodPlaceKey("Vinayak Family Restaurant"),
    );
  });
});

describe("fillTripGaps", () => {
  it("adds local dish stops to reach the minimum without inventing a business", () => {
    const targets = getTripTargets({ days: 1 });
    const plan = content([day(1, [item({ place: "Beach" })])]);
    const filled = fillTripGaps(plan, targets);
    const foodItems = filled.days[0].items.filter((entry) => entry.type === "food");
    expect(foodItems.length).toBeGreaterThanOrEqual(targets.food.minimumPerDay);
    // Every dish stop names a dish and a real area, not a business, and each
    // stop is a different one.
    const names = new Set(foodItems.map((entry) => entry.place));
    expect(names.size).toBe(foodItems.length);
    for (const entry of foodItems) {
      expect(entry.place).toMatch(/^Try .+ around Goa$/);
      expect(entry.tip).toMatch(/Ask locals for a favourite stall/);
      expect(entry.tip).toMatch(/local dish stop/i);
    }
  });

  it("adds local places to reach the minimum sights", () => {
    const targets = getTripTargets({ days: 1, pace: "Balanced" });
    const plan = content([day(1, [food("A"), food("B")])]);
    const filled = fillTripGaps(plan, targets);
    const sights = filled.days[0].items.filter((entry) => entry.type === "attraction");
    expect(sights.length).toBeGreaterThanOrEqual(targets.sights.minimumPerFullDay);
    expect(sights[0].place).toMatch(/around Goa/);
  });

  it("replaces a bar with a family-friendly evening for kids", () => {
    const targets = getTripTargets({ days: 1, extras: { withKids: true } });
    const plan = content([
      day(1, [
        food("A"),
        food("B"),
        item({ place: "Club Tito's", startTime: "22:00", endTime: "23:30" }),
      ]),
    ]);
    const filled = fillTripGaps(plan, targets);
    const places = filled.days[0].items.map((entry) => entry.place).join(" | ");
    expect(places).not.toMatch(/Club Tito/);
    expect(places).toMatch(/family-friendly evening/i);
  });

  it("keeps the day items in time order", () => {
    const targets = getTripTargets({ days: 1, pace: "Balanced" });
    const plan = content([day(1, [item({ place: "Late", startTime: "21:00" })])]);
    const filled = fillTripGaps(plan, targets);
    const times = filled.days[0].items.map((entry) => entry.startTime);
    expect([...times].sort()).toEqual(times);
  });
});

describe("repairTripContent", () => {
  it("returns the plan unchanged when it already meets the targets", async () => {
    const targets = getTripTargets({ days: 2, pace: "Balanced" });
    let repairCalls = 0;
    const result = await repairTripContent({
      content: content([completeDay(1), completeDay(2)]),
      targets,
      repair: async () => {
        repairCalls += 1;
        return null;
      },
    });
    expect(repairCalls).toBe(0);
    expect(result.repairedByModel).toBe(false);
    expect(result.report.ok).toBe(true);
  });

  it("makes exactly one repair call, then validates", async () => {
    const targets = getTripTargets({ days: 1, pace: "Balanced" });
    let repairCalls = 0;
    const result = await repairTripContent({
      content: content([day(1, [food("A")])]),
      targets,
      repair: async () => {
        repairCalls += 1;
        return content([completeDay(1)]);
      },
    });
    expect(repairCalls).toBe(1);
    expect(result.repairedByModel).toBe(true);
    expect(result.report.ok).toBe(true);
  });

  it("fills deterministically when the repair call fails", async () => {
    const targets = getTripTargets({ days: 1, pace: "Balanced" });
    const result = await repairTripContent({
      content: content([day(1, [])]),
      targets,
      repair: async () => {
        throw new Error("model is busy");
      },
    });
    expect(result.repairedByModel).toBe(false);
    expect(result.content.days[0].items.length).toBeGreaterThan(0);
    expect(result.report.ok).toBe(true);
  });

  it("never leaves an empty day", async () => {
    const targets = getTripTargets({ days: 2, pace: "Relaxed" });
    const result = await repairTripContent({
      content: content([day(1, []), day(2, [])]),
      targets,
      repair: async () => null,
    });
    for (const dayPlan of result.content.days) {
      expect(dayPlan.items.length).toBeGreaterThan(0);
    }
    expect(result.report.ok).toBe(true);
  });

  it("stops a forbidden bar even when the model adds one back", async () => {
    const targets = getTripTargets({ days: 1, extras: { withKids: true } });
    const result = await repairTripContent({
      content: content([day(1, [food("A")])]),
      targets,
      repair: async () =>
        content([
          day(1, [
            food("A"),
            food("B"),
            item({ place: "Club Tito's", startTime: "22:00", endTime: "23:30" }),
          ]),
        ]),
    });
    const places = result.content.days[0].items.map((entry) => entry.place).join(" | ");
    expect(places).not.toMatch(/Club Tito/);
    expect(result.report.ageViolations).toEqual([]);
  });
});
