import { describe, expect, it } from "vitest";

import { fillDayFromPlan, enforcePlaceStopRules } from "@/lib/places/plan-places";
import type { PlannedDay, PlacePoolItem } from "@/lib/places/types";
import type { DayPlan, TripPlanContent } from "@/lib/schemas/plan";

function place(placeId: string, name: string): PlacePoolItem {
  return {
    placeId,
    name,
    rank: 1,
    reviewsCount: 1000,
    rating: 4.5,
    address: "",
    source: "google_places",
    generic: false,
    types: ["tourist_attraction"],
    primaryType: "tourist_attraction",
  };
}

function dayWith(items: DayPlan["items"]): DayPlan {
  return { day: 3, date: null, title: "Day 3", summary: "", items };
}

const food = (id: string, time: string): DayPlan["items"][number] => ({
  id,
  startTime: time,
  endTime: time,
  place: "Local food",
  type: "food",
  lat: null,
  lng: null,
  travelTimeToNext: null,
  transportMode: "Walking",
  cost: { amount: 300, currency: "INR", kind: "estimate" },
  tip: "",
  alternatives: [],
});

describe("a day that came back as food only", () => {
  it("gets its planned places back", () => {
    const planned: PlannedDay = {
      day: 3,
      availability: "full",
      places: [place("a", "Victoria Memorial"), place("b", "Indian Museum")],
      extras: [],
    };
    const day = dayWith([food("f1", "13:00"), food("f2", "20:00")]);
    const filled = fillDayFromPlan(day, planned);
    const names = filled.items
      .filter((item) => item.type === "attraction")
      .map((item) => item.place);
    expect(names).toEqual(expect.arrayContaining(["Victoria Memorial", "Indian Museum"]));
  });

  it("does not duplicate a place the day already has", () => {
    const planned: PlannedDay = {
      day: 3,
      availability: "full",
      places: [place("a", "Victoria Memorial"), place("b", "Indian Museum")],
      extras: [],
    };
    const day = dayWith([
      food("f1", "13:00"),
      {
        ...food("v", "10:00"),
        id: "v",
        place: "Victoria Memorial",
        type: "attraction",
      },
    ]);
    const filled = fillDayFromPlan(day, planned);
    const names = filled.items
      .filter((item) => item.type === "attraction")
      .map((item) => item.place);
    expect(names.filter((name) => name === "Victoria Memorial")).toHaveLength(1);
    expect(names).toContain("Indian Museum");
  });

  it("keeps food-only output from passing the stop rules", () => {
    const planned: PlannedDay[] = [
      {
        day: 3,
        availability: "full",
        places: [place("a", "Victoria Memorial")],
        extras: [],
      },
    ];
    const content: TripPlanContent = {
      destination: {
        name: "Kolkata",
        region: "West Bengal",
        country: "India",
        lat: null,
        lng: null,
        summary: "",
        whyChosen: "",
      },
      assumptions: [],
      facts: { startDate: null, endDate: null, days: 1, travellers: 2, tripType: "Round Trip" },
      days: [dayWith([food("f1", "13:00")])],
      transport: {
        toDestination: { mode: "Flight", duration: "4h", cost: { amount: 1, currency: "INR", kind: "estimate" }, notes: "" },
        fromDestination: { mode: "Flight", duration: "4h", cost: { amount: 1, currency: "INR", kind: "estimate" }, notes: "" },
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
    const result = enforcePlaceStopRules(content, planned, "adults");
    const filled = fillDayFromPlan(result.content.days[0], planned[0]);
    const attractions = filled.items.filter((item) => item.type === "attraction");
    expect(attractions).toHaveLength(1);
    expect(attractions[0].place).toBe("Victoria Memorial");
  });
});
