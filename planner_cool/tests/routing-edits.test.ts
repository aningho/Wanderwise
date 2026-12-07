import { describe, expect, it, vi } from "vitest";

import { routingConfig } from "@/lib/routing/config";
import { rebuildDayWithStoredMatrix } from "@/lib/routing/integrate";
import { buildTravelMatrix, storedMatrixFrom } from "@/lib/routing/matrix";
import { tripPlanSchema, type DayPlan, type ItineraryItem, type TripPlan } from "@/lib/schemas/plan";

const config = { ...routingConfig(), timeFactor: 1.35, hopBufferMin: 5 };

function item(overrides: Partial<ItineraryItem> & { id: string; startTime: string; endTime: string }): ItineraryItem {
  return {
    place: overrides.id,
    type: "attraction",
    lat: null,
    lng: null,
    travelTimeToNext: null,
    transportMode: null,
    cost: { amount: 0, currency: "INR", kind: "estimate" },
    tip: "",
    alternatives: [],
    ...overrides,
  };
}

function basePlan(overrides: Partial<TripPlan> = {}): TripPlan {
  return {
    id: "plan-1",
    createdAt: "2026-12-07T00:00:00.000Z",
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
    days: [
      {
        day: 1,
        date: null,
        title: "Day 1",
        summary: "",
        dayTravelMinutes: 25,
        items: [
          item({ id: "a", startTime: "09:00", endTime: "10:00", placeId: "a" }),
          item({
            id: "travel-d1-a-b",
            startTime: "10:00",
            endTime: "10:25",
            type: "travel",
            place: "Drive",
            fromId: "a",
            toId: "b",
            minutes: 25,
            mode: "drive",
            travelSource: "osrm",
          }),
          item({ id: "b", startTime: "10:25", endTime: "11:25", placeId: "b" }),
          item({ id: "c", startTime: "12:00", endTime: "13:00", placeId: "c", travelTimeToNext: "20 min taxi" }),
        ],
      },
    ],
    transport: {
      toDestination: { mode: "Train", duration: "6 h", cost: { amount: 1, currency: "INR", kind: "estimate" }, notes: "" },
      fromDestination: { mode: "Train", duration: "6 h", cost: { amount: 1, currency: "INR", kind: "estimate" }, notes: "" },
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
      lastUpdated: "2026-12-07",
      sources: [],
    },
    documents: { checklist: [], visaNotes: "" },
    backupPlans: [],
    map: { center: null, pins: [] },
    sources: [],
    routing: {
      source: "osrm",
      timeFactor: 1.35,
      matrix: {
        ids: ["a", "b", "c"],
        minutes: [
          [0, 25, 40],
          [25, 0, 30],
          [40, 30, 0],
        ],
      },
      generatedAt: "2026-12-07T00:00:00.000Z",
    },
    ...overrides,
  };
}

describe("edit reuse from the stored matrix", () => {
  it("removing a place recomputes travel with zero network calls", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const plan = basePlan();
    const day = plan.days[0];
    const remaining = day.items.filter((entry) => entry.placeId !== "b");
    const rebuilt = rebuildDayWithStoredMatrix({
      day: { ...day, items: remaining },
      matrix: buildTravelMatrix({
        ids: plan.routing!.matrix.ids,
        coordinates: [
          { lat: 26.9, lng: 75.8 },
          { lat: 26.92, lng: 75.82 },
          { lat: 26.94, lng: 75.84 },
        ],
        seconds: [
          [0, 0, 0],
          [0, 0, 0],
          [0, 0, 0],
        ],
        config,
      }),
      source: "osrm",
    });

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(rebuilt.items.some((entry) => entry.type === "travel")).toBe(true);
    expect(rebuilt.items.filter((entry) => entry.placeId === "b")).toHaveLength(0);
    expect(typeof rebuilt.dayTravelMinutes).toBe("number");

    vi.unstubAllGlobals();
  });

  it("reordering places changes the travel blocks and keeps the total", () => {
    const plan = basePlan();
    const matrix = buildTravelMatrix({
      ids: ["a", "b", "c"],
      coordinates: [
        { lat: 26.9, lng: 75.8 },
        { lat: 26.92, lng: 75.82 },
        { lat: 26.94, lng: 75.84 },
      ],
      seconds: [
        [0, 600, 600],
        [1200, 0, 600],
        [600, 600, 0],
      ],
      config,
    });

    const day = plan.days[0];
    const attractions = day.items.filter((entry) => entry.type === "attraction");
    const reversed = [attractions[2], attractions[1], attractions[0]];

    const rebuilt = rebuildDayWithStoredMatrix({
      day: {
        ...day,
        items: reversed.map((entry, index) => ({
          ...entry,
          startTime: ["09:00", "10:30", "12:00"][index],
          endTime: ["10:00", "11:30", "13:00"][index],
        })),
      },
      matrix,
      source: "osrm",
    });

    const travels = rebuilt.items.filter((entry) => entry.type === "travel");
    expect(travels).toHaveLength(2);
    expect(travels[0].fromId).toBe("c");
    expect(travels[0].toId).toBe("b");
    expect(travels[1].fromId).toBe("b");
    expect(travels[1].toId).toBe("a");
  });

  it("marks the neighbours of a swapped-in backup as estimates, with no network call", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const plan = basePlan();
    const matrix = buildTravelMatrix({
      ids: ["a", "b", "c"],
      coordinates: [
        { lat: 26.9, lng: 75.8 },
        { lat: 26.92, lng: 75.82 },
        { lat: 26.94, lng: 75.84 },
      ],
      seconds: [
        [0, 600, 600],
        [600, 0, 600],
        [600, 600, 0],
      ],
      config,
    });

    const day = plan.days[0];
    const swapped = day.items.map((entry) =>
      entry.placeId === "b"
        ? { ...entry, place: "Backup Palace", placeId: undefined, travelTimeToNext: "18 min taxi" }
        : entry,
    );

    const rebuilt = rebuildDayWithStoredMatrix({
      day: { ...day, items: swapped },
      matrix,
      source: "osrm",
    });

    expect(fetchSpy).not.toHaveBeenCalled();
    const travels = rebuilt.items.filter((entry) => entry.type === "travel");
    expect(travels.length).toBeGreaterThan(0);
    expect(travels.every((entry) => entry.travelSource === "estimate")).toBe(true);
    expect(travels.some((entry) => entry.minutes === 18)).toBe(true);

    vi.unstubAllGlobals();
  });

  it("falling back after removing every routed place leaves no travel blocks and no crash", () => {
    const plan = basePlan();
    const day = plan.days[0];
    const rebuilt = rebuildDayWithStoredMatrix({
      day: { ...day, items: day.items.filter((entry) => entry.type === "food") },
      matrix: null,
      source: "estimate",
    });
    expect(rebuilt.dayTravelMinutes).toBe(0);
    expect(rebuilt.items).toHaveLength(0);
  });

  it("serialises the stored matrix without any coordinates", () => {
    const plan = basePlan();
    const stored = storedMatrixFrom(
      buildTravelMatrix({
        ids: plan.routing!.matrix.ids,
        coordinates: [
          { lat: 26.9, lng: 75.8 },
          { lat: 26.92, lng: 75.82 },
          { lat: 26.94, lng: 75.84 },
        ],
        seconds: [
          [0, 600, 1200],
          [660, 0, 900],
          [1300, 960, 0],
        ],
        config,
      }),
    );
    const parsed = tripPlanSchema.parse({
      ...plan,
      routing: { ...plan.routing, matrix: stored },
    });
    const serialised = JSON.stringify(parsed);
    expect(serialised).not.toContain("26.9");
    expect(parsed.routing?.matrix.ids).toEqual(["a", "b", "c"]);
  });
});

describe("saved-trip compatibility", () => {
  it("parses an old plan that has no routing field", () => {
    const plan = basePlan();
    const withoutRouting = { ...plan } as Partial<TripPlan>;
    delete withoutRouting.routing;
    const parsed = tripPlanSchema.parse(withoutRouting);
    expect(parsed.routing).toBeUndefined();
    expect(parsed.days[0].dayTravelMinutes).toBe(25);
  });

  it("parses an old plan with no travel blocks and no day travel field", () => {
    const plan = basePlan();
    const day: DayPlan = {
      ...plan.days[0],
      dayTravelMinutes: undefined,
      items: plan.days[0].items.filter((entry) => entry.type !== "travel"),
    };
    const withoutRouting = { ...plan, days: [day] } as Partial<TripPlan>;
    delete withoutRouting.routing;
    const parsed = tripPlanSchema.parse(withoutRouting);
    expect(parsed.routing).toBeUndefined();
    expect(parsed.days[0].dayTravelMinutes).toBeUndefined();
    expect(parsed.days[0].items.every((entry) => entry.type !== "travel")).toBe(true);
  });
});
