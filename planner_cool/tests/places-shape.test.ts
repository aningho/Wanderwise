import { beforeEach, describe, expect, it, vi } from "vitest";

import { clampTripShape, deterministicShape, generateTripShape, type ShapeRequest } from "@/lib/places/shape";
import type { TripShape } from "@/lib/places/types";

function request(overrides: Partial<ShapeRequest> = {}): ShapeRequest {
  return {
    destination: "Jaipur",
    days: 4,
    pace: "Balanced",
    interests: [],
    ageGroups: [],
    withKids: false,
    withSeniors: false,
    wantsNightlife: false,
    freeText: "",
    today: "2026-12-06",
    ...overrides,
  };
}

function shapeOf(days: TripShape["days"], notes = ""): TripShape {
  return { days, notes };
}

describe("shape clamping", () => {
  it("gives each day the capacity for its pace", () => {
    const balanced = clampTripShape(
      shapeOf([
        { day: 1, availability: "full", touristPlaces: 9, extras: [] },
        { day: 2, availability: "full", touristPlaces: 9, extras: [] },
        { day: 3, availability: "full", touristPlaces: 9, extras: [] },
      ]),
      request({ days: 3 }),
    );
    expect(balanced.days.map((day) => day.touristPlaces)).toEqual([2, 4, 2]);

    const packed = clampTripShape(
      shapeOf([{ day: 1, availability: "full", touristPlaces: 9, extras: [] }]),
      request({ days: 1, pace: "Packed" }),
    );
    expect(packed.days[0].touristPlaces).toBe(5);

    const relaxed = clampTripShape(
      shapeOf([{ day: 1, availability: "full", touristPlaces: 9, extras: [] }]),
      request({ days: 1, pace: "Relaxed" }),
    );
    expect(relaxed.days[0].touristPlaces).toBe(3);
  });

  it("limits arrival and departure days to two slots", () => {
    const clamped = clampTripShape(
      shapeOf([
        { day: 1, availability: "arrival", touristPlaces: 5, extras: [] },
        { day: 2, availability: "full", touristPlaces: 4, extras: [] },
        { day: 3, availability: "departure", touristPlaces: 5, extras: [] },
      ]),
      request({ days: 3 }),
    );
    expect(clamped.days[0].touristPlaces).toBe(2);
    expect(clamped.days[2].touristPlaces).toBe(2);
    expect(clamped.days[0].availability).toBe("arrival");
    expect(clamped.days[2].availability).toBe("departure");
  });

  it("moves a day's availability to the right day even if the model mislabels it", () => {
    const clamped = clampTripShape(
      shapeOf([
        { day: 1, availability: "full", touristPlaces: 4, extras: [] },
        { day: 2, availability: "departure", touristPlaces: 4, extras: [] },
      ]),
      request({ days: 2 }),
    );
    expect(clamped.days[1].availability).toBe("departure");
  });

  it("never leaves a full-capacity day without a tourist place", () => {
    const clamped = clampTripShape(
      shapeOf([
        {
          day: 1,
          availability: "full",
          touristPlaces: 0,
          extras: [
            { kind: "mall", reason: "shopping" },
            { kind: "market", reason: "food" },
          ],
        },
      ]),
      request({ days: 1 }),
    );
    expect(clamped.days[0].touristPlaces).toBeGreaterThanOrEqual(1);
    expect(clamped.days[0].extras.length + clamped.days[0].touristPlaces).toBeLessThanOrEqual(4);
  });

  it("drops extras in mall, market, night market, sunset, nightlife, sunrise order", () => {
    const clamped = clampTripShape(
      shapeOf([
        {
          day: 2,
          availability: "full",
          touristPlaces: 1,
          extras: [
            { kind: "sunrise", reason: "beach" },
            { kind: "nightlife", reason: "party" },
            { kind: "sunset", reason: "view" },
            { kind: "night_market", reason: "food" },
            { kind: "market", reason: "shops" },
            { kind: "mall", reason: "shopping" },
          ],
        },
      ]),
      request({ days: 2, wantsNightlife: true }),
    );
    const kinds = clamped.days[1].extras.map((extra) => extra.kind);
    expect(kinds).not.toContain("mall");
    expect(kinds).not.toContain("market");
    expect(kinds).not.toContain("night_market");
    expect(kinds).not.toContain("sunset");
  });

  it("allows at most two extras a day", () => {
    const clamped = clampTripShape(
      shapeOf([
        {
          day: 1,
          availability: "full",
          touristPlaces: 2,
          extras: [
            { kind: "mall", reason: "shopping" },
            { kind: "market", reason: "food" },
            { kind: "sunset", reason: "view" },
          ],
        },
      ]),
      request({ days: 1 }),
    );
    expect(clamped.days[0].extras.length).toBeLessThanOrEqual(2);
  });
});

describe("sunrise and nightlife rules", () => {
  it("never puts a sunrise on the arrival day", () => {
    const clamped = clampTripShape(
      shapeOf([
        { day: 1, availability: "arrival", touristPlaces: 1, extras: [{ kind: "sunrise", reason: "beach" }] },
        { day: 2, availability: "full", touristPlaces: 3, extras: [] },
        { day: 3, availability: "departure", touristPlaces: 2, extras: [] },
      ]),
      request({ days: 3 }),
    );
    expect(clamped.days[0].extras).toEqual([]);
  });

  it("allows at most one sunrise per three days", () => {
    const clamped = clampTripShape(
      shapeOf([
        { day: 2, availability: "full", touristPlaces: 3, extras: [{ kind: "sunrise", reason: "beach" }] },
        { day: 3, availability: "full", touristPlaces: 3, extras: [{ kind: "sunrise", reason: "view" }] },
        { day: 4, availability: "full", touristPlaces: 3, extras: [{ kind: "sunrise", reason: "hills" }] },
        { day: 5, availability: "full", touristPlaces: 3, extras: [{ kind: "sunrise", reason: "lake" }] },
      ]),
      request({ days: 5 }),
    );
    const sunrises = clamped.days.flatMap((day) => day.extras.filter((extra) => extra.kind === "sunrise"));
    expect(sunrises).toHaveLength(1);
  });

  it("never allows a sunrise right after a nightlife extra", () => {
    const clamped = clampTripShape(
      shapeOf([
        { day: 2, availability: "full", touristPlaces: 3, extras: [{ kind: "nightlife", reason: "pub" }] },
        { day: 3, availability: "full", touristPlaces: 3, extras: [{ kind: "sunrise", reason: "beach" }] },
        { day: 4, availability: "full", touristPlaces: 3, extras: [] },
        { day: 5, availability: "full", touristPlaces: 3, extras: [] },
      ]),
      request({ days: 5, wantsNightlife: true }),
    );
    expect(clamped.days[1].extras.map((extra) => extra.kind)).not.toContain("sunrise");
  });

  it("replaces nightlife with a family night for kids", () => {
    const clamped = clampTripShape(
      shapeOf([
        { day: 2, availability: "full", touristPlaces: 3, extras: [{ kind: "nightlife", reason: "pub" }] },
        { day: 3, availability: "full", touristPlaces: 3, extras: [{ kind: "family_night", reason: "night market" }] },
        { day: 4, availability: "full", touristPlaces: 3, extras: [] },
      ]),
      request({ days: 4, withKids: true, wantsNightlife: true }),
    );
    const kinds = clamped.days.flatMap((day) => day.extras.map((extra) => extra.kind));
    expect(kinds).not.toContain("nightlife");
  });

  it("forbids nightlife for seniors", () => {
    const clamped = clampTripShape(
      shapeOf([
        { day: 2, availability: "full", touristPlaces: 3, extras: [{ kind: "nightlife", reason: "pub" }] },
        { day: 3, availability: "full", touristPlaces: 3, extras: [] },
        { day: 4, availability: "full", touristPlaces: 3, extras: [] },
      ]),
      request({ days: 4, withSeniors: true }),
    );
    const kinds = clamped.days.flatMap((day) => day.extras.map((extra) => extra.kind));
    expect(kinds).not.toContain("nightlife");
  });

  it("allows nightlife for adults who asked for it, but not more than one per two days", () => {
    const clamped = clampTripShape(
      shapeOf([
        { day: 2, availability: "full", touristPlaces: 3, extras: [{ kind: "nightlife", reason: "pub" }] },
        { day: 3, availability: "full", touristPlaces: 3, extras: [{ kind: "nightlife", reason: "club" }] },
        { day: 4, availability: "full", touristPlaces: 3, extras: [{ kind: "nightlife", reason: "bar" }] },
      ]),
      request({ days: 4, wantsNightlife: true }),
    );
    const nightlife = clamped.days.flatMap((day) =>
      day.extras.filter((extra) => extra.kind === "nightlife"),
    );
    expect(nightlife.length).toBeLessThanOrEqual(2);
    expect(nightlife.length).toBeGreaterThan(0);
  });

  it("forbids nightlife for adults who did not ask for it", () => {
    const clamped = clampTripShape(
      shapeOf([
        { day: 2, availability: "full", touristPlaces: 3, extras: [{ kind: "nightlife", reason: "pub" }] },
        { day: 3, availability: "full", touristPlaces: 3, extras: [] },
        { day: 4, availability: "full", touristPlaces: 3, extras: [] },
      ]),
      request({ days: 4 }),
    );
    const kinds = clamped.days.flatMap((day) => day.extras.map((extra) => extra.kind));
    expect(kinds).not.toContain("nightlife");
  });
});

describe("open, 2-day trips", () => {
  it("treats both days as arrival and departure", () => {
    const clamped = clampTripShape(
      shapeOf([
        { day: 1, availability: "arrival", touristPlaces: 3, extras: [] },
        { day: 2, availability: "departure", touristPlaces: 3, extras: [] },
      ]),
      request({ days: 2 }),
    );
    expect(clamped.days.map((day) => day.touristPlaces)).toEqual([2, 2]);
  });

  it("treats a one-day trip as one full day and fills its capacity", () => {
    const clamped = clampTripShape(
      shapeOf([{ day: 1, availability: "arrival", touristPlaces: 3, extras: [] }]),
      request({ days: 1 }),
    );
    expect(clamped.days[0].availability).toBe("full");
    expect(clamped.days[0].touristPlaces).toBe(4);
  });

  it("tops up an under-filled full day to the pace capacity", () => {
    const clamped = clampTripShape(
      shapeOf([
        { day: 1, availability: "arrival", touristPlaces: 2, extras: [] },
        { day: 2, availability: "full", touristPlaces: 1, extras: [] },
        { day: 3, availability: "departure", touristPlaces: 2, extras: [] },
      ]),
      request({ days: 3 }),
    );
    expect(clamped.days.map((day) => day.touristPlaces)).toEqual([2, 4, 2]);
  });

  it("leaves room for a day's extras when topping up", () => {
    const clamped = clampTripShape(
      shapeOf([
        {
          day: 1,
          availability: "arrival",
          touristPlaces: 1,
          extras: [],
        },
        {
          day: 2,
          availability: "full",
          touristPlaces: 1,
          extras: [{ kind: "mall", reason: "shopping" }],
        },
        { day: 3, availability: "departure", touristPlaces: 1, extras: [] },
      ]),
      request({ days: 3, interests: ["Shopping"] }),
    );
    expect(clamped.days[1].touristPlaces).toBe(3);
    expect(clamped.days[1].extras).toHaveLength(1);
  });

  it("drops a mall extra when the traveller has no shopping signal", () => {
    const clamped = clampTripShape(
      shapeOf([
        { day: 1, availability: "arrival", touristPlaces: 1, extras: [] },
        {
          day: 2,
          availability: "full",
          touristPlaces: 3,
          extras: [{ kind: "mall", reason: "shopping" }],
        },
        { day: 3, availability: "departure", touristPlaces: 1, extras: [] },
      ]),
      request({ days: 3, interests: ["History"] }),
    );
    expect(clamped.days[1].extras).toEqual([]);
  });
});

describe("deterministic fallback", () => {
  it("uses pace capacity for full days and two for arrival and departure", () => {
    const shape = clampTripShape(deterministicShape(request({ days: 4 })), request({ days: 4 }));
    expect(shape.days.map((day) => day.touristPlaces)).toEqual([2, 4, 4, 2]);
    expect(shape.days.flatMap((day) => day.extras)).toEqual([]);
  });
});

describe("generateTripShape", () => {
  beforeEach(() => {
    vi.stubEnv("GEMINI_API_KEY", "");
  });

  it("falls back deterministically without a Gemini key", async () => {
    const result = await generateTripShape(request({ days: 3 }));
    expect(result.usedFallback).toBe(true);
    expect(result.shape.days).toHaveLength(3);
    expect(result.shape.days.map((day) => day.touristPlaces)).toEqual([2, 4, 2]);
  });
});
