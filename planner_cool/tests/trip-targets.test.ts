import { describe, expect, it } from "vitest";

import {
  describeAgeRule,
  describeTargets,
  foodRangeForDay,
  getAgeRule,
  getTripTargets,
  hasKids,
  hasSeniors,
  sightRangeForDay,
} from "@/lib/ai/trip-targets";

describe("getTripTargets — food and sights scale with days", () => {
  it("1 day", () => {
    const targets = getTripTargets({ days: 1, pace: "Balanced" });
    expect(targets.days).toBe(1);
    expect(targets.food.perFullDay).toBe(4);
    expect(targets.food.target).toBe(4);
    expect(targets.food.minimumPerDay).toBe(2);
    expect(targets.food.candidateTarget).toBe(6); // ~30% more
    expect(targets.sights.perDay).toEqual({ min: 3, max: 4 });
  });

  it("2 days gives 8 food stops", () => {
    expect(getTripTargets({ days: 2 }).food.target).toBe(8);
  });

  it("3 days gives 12 food stops", () => {
    expect(getTripTargets({ days: 3 }).food.target).toBe(12);
  });

  it("5 days gives 20 food stops and 2 late-night options max", () => {
    const targets = getTripTargets({
      days: 5,
      interests: ["Nightlife"],
    });
    expect(targets.food.target).toBe(20);
    expect(targets.food.candidateTarget).toBe(26);
    expect(targets.lateNight.maxCount).toBe(2);
  });

  it("respects each pace", () => {
    expect(getTripTargets({ days: 3, pace: "Relaxed" }).sights.perDay).toEqual({
      min: 2,
      max: 3,
    });
    expect(getTripTargets({ days: 3, pace: "Balanced" }).sights.perDay).toEqual({
      min: 3,
      max: 4,
    });
    expect(getTripTargets({ days: 3, pace: "Packed" }).sights.perDay).toEqual({
      min: 4,
      max: 5,
    });
  });

  it("clamps nonsense day counts instead of crashing", () => {
    expect(getTripTargets({ days: 0 }).days).toBe(1);
    expect(getTripTargets({ days: 999 }).days).toBe(21);
    expect(getTripTargets({}).days).toBe(3);
  });
});

describe("arrival and departure day ranges", () => {
  const targets = getTripTargets({ days: 4, pace: "Balanced" });

  it("uses 1–2 sights on the arrival and departure days", () => {
    expect(sightRangeForDay(targets, 1)).toEqual({ min: 1, max: 2 });
    expect(sightRangeForDay(targets, 4)).toEqual({ min: 1, max: 2 });
    expect(sightRangeForDay(targets, 2)).toEqual({ min: 3, max: 4 });
  });

  it("never drops below 2 food stops on any day", () => {
    for (const day of [1, 2, 3, 4]) {
      expect(foodRangeForDay(targets, day).minimum).toBeGreaterThanOrEqual(2);
    }
  });

  it("uses the two-stop floor on arrival and departure days", () => {
    expect(foodRangeForDay(targets, 1)).toEqual({ target: 2, minimum: 2 });
    expect(foodRangeForDay(targets, 4)).toEqual({ target: 2, minimum: 2 });
    expect(foodRangeForDay(targets, 2)).toEqual({ target: 4, minimum: 2 });
  });

  it("treats a one-day trip as a full day, not arrival plus departure", () => {
    const single = getTripTargets({ days: 1 });
    expect(sightRangeForDay(single, 1)).toEqual({ min: 3, max: 4 });
  });
});

describe("sunrise slot", () => {
  it("allows one morning on a 3-day trip for a suitable interest", () => {
    const targets = getTripTargets({ days: 3, interests: ["Nature"] });
    expect(targets.sunrise.allowed).toBe(true);
    expect(targets.sunrise.maxCount).toBe(1);
    expect(targets.sunrise.time).toBe("06:00");
  });

  it("allows none on a 2-day trip", () => {
    expect(getTripTargets({ days: 2, interests: ["Nature"] }).sunrise.maxCount).toBe(0);
  });

  it("allows two on a 6-day trip", () => {
    expect(
      getTripTargets({ days: 6, interests: ["Photography"] }).sunrise.maxCount,
    ).toBe(2);
  });

  it("is off when neither the interests nor the pace suit it", () => {
    const targets = getTripTargets({
      days: 4,
      pace: "Relaxed",
      interests: ["Shopping"],
    });
    expect(targets.sunrise.allowed).toBe(false);
    expect(targets.sunrise.reason).toMatch(/interest or suitable pace/i);
  });

  it("is on for a Packed pace even without a sunrise interest", () => {
    expect(getTripTargets({ days: 3, pace: "Packed" }).sunrise.allowed).toBe(true);
  });
});

describe("age rule", () => {
  it("kids from age groups", () => {
    expect(hasKids({ health: { ageGroups: ["Under 12"] } })).toBe(true);
    expect(hasKids({ health: { ageGroups: ["13–19"] } })).toBe(true);
    expect(getAgeRule({ health: { ageGroups: ["Under 12", "20–30"] } })).toBe("kids");
  });

  it("kids from the with-kids toggle", () => {
    expect(getAgeRule({ extras: { withKids: true } })).toBe("kids");
  });

  it("seniors from the 60+ age group or the toggle", () => {
    expect(getAgeRule({ health: { ageGroups: ["60+"] } })).toBe("seniors");
    expect(getAgeRule({ extras: { withSeniors: true } })).toBe("seniors");
    expect(hasSeniors({ extras: { withSeniors: true } })).toBe(true);
  });

  it("adults when nothing younger or older is selected", () => {
    expect(getAgeRule({ health: { ageGroups: ["20–30", "31–45"] } })).toBe("adults");
    expect(getAgeRule({})).toBe("adults");
  });

  it("kids win in a mixed group", () => {
    expect(
      getAgeRule({
        health: { ageGroups: ["Under 12", "60+"] },
        extras: { withSeniors: true },
      }),
    ).toBe("kids");
  });

  it("seniors beat adults in a mixed group", () => {
    expect(getAgeRule({ health: { ageGroups: ["60+"] }, extras: { withKids: false } })).toBe(
      "seniors",
    );
  });
});

describe("late night", () => {
  it("is off for kids even when Nightlife is chosen", () => {
    const targets = getTripTargets({
      days: 4,
      interests: ["Nightlife"],
      extras: { withKids: true },
    });
    expect(targets.lateNight.allowed).toBe(false);
    expect(targets.lateNight.reason).toMatch(/under-18/i);
  });

  it("is off for seniors", () => {
    expect(
      getTripTargets({ days: 4, interests: ["Nightlife"], extras: { withSeniors: true } })
        .lateNight.allowed,
    ).toBe(false);
  });

  it("is on for adults who chose Nightlife", () => {
    const targets = getTripTargets({ days: 4, interests: ["Nightlife"] });
    expect(targets.lateNight.allowed).toBe(true);
    expect(targets.lateNight.maxCount).toBe(1);
    expect(targets.lateNight.endBy).toBe("00:00");
  });

  it("is on for adults whose free text mentions a bar or friends", () => {
    expect(
      getTripTargets({ days: 4, specialInterests: "we love a good bar crawl" }).lateNight
        .allowed,
    ).toBe(true);
    expect(getTripTargets({ days: 4, uniqueTrip: "trip with friends" }).lateNight.allowed).toBe(
      true,
    );
  });

  it("does not match a false positive like 'barbecue'", () => {
    expect(
      getTripTargets({ days: 4, specialInterests: "a barbecue on the beach" }).lateNight.allowed,
    ).toBe(false);
  });

  it("is off for adults with no nightlife signal", () => {
    expect(getTripTargets({ days: 4, interests: ["Food"] }).lateNight.allowed).toBe(false);
  });

  it("is off on a 1-day trip", () => {
    expect(
      getTripTargets({ days: 1, interests: ["Nightlife"] }).lateNight.allowed,
    ).toBe(false);
  });
});

describe("prompt text", () => {
  it("describes every number the model needs", () => {
    const text = describeTargets(getTripTargets({ days: 3, pace: "Packed", interests: ["Nature"] }));
    expect(text).toContain("4 stops per full day");
    expect(text).toContain("12 in total");
    expect(text).toContain("4–5 per full day");
    expect(text).toContain("sunrise");
    expect(text).toContain("70%");
  });

  it("describes the age rule in plain language", () => {
    expect(describeAgeRule("kids")).toMatch(/NEVER suggest bars/i);
    expect(describeAgeRule("seniors")).toMatch(/quiet/i);
    expect(describeAgeRule("adults")).toMatch(/Legal drinking age/i);
  });
});
