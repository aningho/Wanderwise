import { describe, expect, it } from "vitest";

import { enforcePlaceStopRules, fillDayFromPlan, placePayloadFor } from "@/lib/places/plan-places";
import { resolveExtras } from "@/lib/places/extras";
import type { PlannedDay, PlacePoolItem, ResolvedExtra } from "@/lib/places/types";
import type { DayPlan, TripPlanContent } from "@/lib/schemas/plan";

function poolPlace(
  placeId: string,
  name: string,
  types: string[] = ["tourist_attraction"],
): PlacePoolItem {
  return {
    placeId,
    name,
    rank: 1,
    reviewsCount: 100,
    rating: 4.5,
    address: `${name}, Jaipur`,
    source: "google_places",
    generic: false,
    types,
    primaryType: types[0] ?? null,
  };
}

function contentWith(day: DayPlan): TripPlanContent {
  return {
    destination: {
      name: "Jaipur",
      region: "Rajasthan",
      country: "India",
      lat: null,
      lng: null,
      summary: "",
      whyChosen: "",
    },
    assumptions: [],
    facts: { startDate: null, endDate: null, days: 1, travellers: 2, tripType: "Round Trip" },
    days: [day],
    transport: {
      toDestination: { mode: "Train", duration: "6h", cost: { amount: 1, currency: "INR", kind: "estimate" }, notes: "" },
      fromDestination: { mode: "Train", duration: "6h", cost: { amount: 1, currency: "INR", kind: "estimate" }, notes: "" },
      local: [],
    },
    accommodation: [],
    food: { perDay: [], dietaryNotes: [] },
    budget: {
      style: "Balanced",
      currency: "INR",
      lines: [],
      totalPerPerson: { amount: 0, currency: "INR", kind: "estimate" },
      totalGroup: { amount: 0, currency: "INR", kind: "estimate" },
      emergencyReserve: { amount: 0, currency: "INR", kind: "estimate" },
      target: null,
      targetMode: null,
      status: "none",
      overBy: null,
      cutCosts: [],
    },
    safety: {
      weather: [],
      hazards: [],
      advisories: [],
      activityRisks: [],
      health: [],
      localLaws: [],
      emergencyNumbers: [],
      lastUpdated: "2026-12-06",
      sources: [],
    },
    documents: { checklist: [], visaNotes: "" },
    backupPlans: [],
    map: { center: null, pins: [] },
    sources: [],
  };
}

function attraction(place: string, placeId?: string, generic?: boolean): DayPlan["items"][number] {
  return {
    id: place,
    startTime: "10:00",
    endTime: "11:00",
    place,
    type: "attraction",
    lat: null,
    lng: null,
    travelTimeToNext: null,
    transportMode: "Walking",
    cost: { amount: 0, currency: "INR", kind: "estimate" },
    tip: "",
    alternatives: [],
    placeId,
    generic,
  };
}

describe("place stop rules", () => {
  it("removes an unknown place from Gemini and refills from the plan", () => {
    const planned: PlannedDay[] = [
      {
        day: 1,
        availability: "full",
        places: [poolPlace("a", "Amber Fort"), poolPlace("b", "Hawa Mahal")],
        extras: [],
      },
    ];
    const content = contentWith({
      day: 1,
      date: null,
      title: "Day 1",
      summary: "",
      items: [attraction("Amber Fort", "a"), attraction("Invented Palace", "zzz")],
    });

    const result = enforcePlaceStopRules(content, planned, "adults");
    expect(result.problems.some((problem) => problem.includes("zzz"))).toBe(true);
    const names = result.content.days[0].items.map((item) => item.place);
    expect(names).not.toContain("Invented Palace");

    const filled = fillDayFromPlan(result.content.days[0], planned[0]);
    expect(filled.items.map((item) => item.place)).toEqual(
      expect.arrayContaining(["Amber Fort", "Hawa Mahal"]),
    );
    expect(new Set(filled.items.map((item) => item.place)).size).toBe(
      filled.items.length,
    );
  });

  it("removes a bar returned for a kids trip", () => {
    const planned: PlannedDay[] = [
      {
        day: 1,
        availability: "full",
        places: [
          poolPlace("a", "Amber Fort"),
          poolPlace("bar", "Sky Bar", ["bar"]),
        ],
        extras: [],
      },
    ];
    const content = contentWith({
      day: 1,
      date: null,
      title: "Day 1",
      summary: "",
      items: [attraction("Amber Fort", "a"), attraction("Sky Bar", "bar")],
    });

    const result = enforcePlaceStopRules(content, planned, "kids");
    expect(result.content.days[0].items.map((item) => item.place)).toEqual(["Amber Fort"]);
    expect(result.problems.some((problem) => problem.includes("nightlife"))).toBe(true);
  });

  it("removes a place that belongs to another day", () => {
    const planned: PlannedDay[] = [
      { day: 1, availability: "full", places: [poolPlace("a", "Amber Fort")], extras: [] },
      { day: 2, availability: "full", places: [poolPlace("b", "Hawa Mahal")], extras: [] },
    ];
    const content = contentWith({
      day: 1,
      date: null,
      title: "Day 1",
      summary: "",
      items: [attraction("Hawa Mahal", "b")],
    });

    const result = enforcePlaceStopRules(content, planned, "adults");
    expect(result.content.days[0].items.map((item) => item.place)).toEqual([]);
  });

  it("keeps generic extras", () => {
    const planned: PlannedDay[] = [
      { day: 1, availability: "full", places: [poolPlace("a", "Amber Fort")], extras: [] },
    ];
    const content = contentWith({
      day: 1,
      date: null,
      title: "Day 1",
      summary: "",
      items: [attraction("Amber Fort", "a"), attraction("Evening at a local night market", undefined, true)],
    });
    const result = enforcePlaceStopRules(content, planned, "adults");
    expect(result.content.days[0].items).toHaveLength(2);
  });

  it("builds the payload with public fields only", () => {
    const payload = placePayloadFor({
      day: 1,
      availability: "full",
      places: [poolPlace("a", "Amber Fort")],
      extras: [],
    });
    expect(payload.touristPlaces[0]).toEqual({
      placeId: "a",
      name: "Amber Fort",
      address: "Amber Fort, Jaipur",
      rating: 4.5,
      reviewsCount: 100,
      openingHours: null,
    });
    expect("location" in payload.touristPlaces[0]).toBe(false);
  });
});

describe("extras resolution", () => {
  it("uses the pool first and asks for a request only when nothing fits", () => {
    const pool = [
      poolPlace("v", "Sunrise Viewpoint", ["scenic_spot"]),
      poolPlace("m", "City Mall", ["shopping_mall"]),
    ];
    const resolution = resolveExtras({
      days: [
        {
          day: 1,
          extras: [
            { kind: "sunrise", reason: "" },
            { kind: "mall", reason: "" },
          ],
        },
      ],
      pool,
      easyAccessOnly: false,
      nightlifeAllowed: true,
      allowExtraRequest: true,
    });
    const extras = resolution.resolved.get(1) ?? [];
    expect(extras[0].name).toBe("Sunrise Viewpoint");
    expect(extras[1].name).toBe("City Mall");
    expect(resolution.missingKinds).toEqual([]);
  });

  it("keeps missing extras generic", () => {
    const resolution = resolveExtras({
      days: [{ day: 1, extras: [{ kind: "nightlife", reason: "" }] }],
      pool: [],
      easyAccessOnly: false,
      nightlifeAllowed: true,
      allowExtraRequest: false,
    });
    const extra = resolution.resolved.get(1)?.[0] as ResolvedExtra;
    expect(extra.generic).toBe(true);
    expect(extra.place).toBeNull();
    expect(extra.name.length).toBeGreaterThan(0);
  });

  it("never uses nightlife for kids", () => {
    const resolution = resolveExtras({
      days: [{ day: 1, extras: [{ kind: "nightlife", reason: "" }] }],
      pool: [poolPlace("bar", "Sky Bar", ["bar"])],
      easyAccessOnly: true,
      nightlifeAllowed: false,
      allowExtraRequest: false,
    });
    const extra = resolution.resolved.get(1)?.[0] as ResolvedExtra;
    expect(extra.kind).toBe("family_night");
    expect(extra.place).toBeNull();
  });

  it("does not request Google for a sunrise or sunset that falls back to generic", () => {
    const resolution = resolveExtras({
      days: [
        {
          day: 1,
          extras: [
            { kind: "sunset", reason: "" },
            { kind: "sunrise", reason: "" },
          ],
        },
      ],
      pool: [poolPlace("hill", "Nahargarh Fort", ["castle"])],
      easyAccessOnly: false,
      nightlifeAllowed: false,
      allowExtraRequest: true,
    });
    expect(resolution.missingKinds).toEqual([]);
  });

  it("does request Google for a market that has no real name", () => {
    const resolution = resolveExtras({
      days: [{ day: 1, extras: [{ kind: "market", reason: "" }] }],
      pool: [poolPlace("hill", "Nahargarh Fort", ["castle"])],
      easyAccessOnly: false,
      nightlifeAllowed: false,
      allowExtraRequest: true,
    });
    expect(resolution.missingKinds).toEqual(["market"]);
  });
});
