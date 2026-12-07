import { describe, expect, it, vi } from "vitest";

import { routingConfig } from "@/lib/routing/config";
import { applyDayRouting } from "@/lib/routing/day-routing";
import { applyRoutingToDays, restoreStopOrder } from "@/lib/routing/integrate";
import { buildTravelMatrix } from "@/lib/routing/matrix";
import { optimiseRoutes, type OptimiseDayInput } from "@/lib/routing/optimizer";
import { buildPlanRouting } from "@/lib/routing/plan-routing";
import { makeTravelItem, insertTravelBlocks, retimeItems, sumTravel } from "@/lib/routing/timeline";
import type { DayPlan, ItineraryItem } from "@/lib/schemas/plan";
import type { PlannedDay } from "@/lib/places/types";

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

function day(dayNumber: number, items: ItineraryItem[]): DayPlan {
  return { day: dayNumber, date: null, title: `Day ${dayNumber}`, summary: "", items };
}

const charDistance = (a: string, b: string) => {
  const lat = (value: string) => 26.9 + (value.charCodeAt(0) - 96) * 0.01;
  const lng = (value: string) => 75.8 + (value.charCodeAt(0) - 96) * 0.01;
  return { lat: lat(a) + lat(b), lng: lng(a) + lng(b) };
};

describe("plan routing pipeline", () => {
  it("builds one matrix for the selected places and a routing record", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        code: "Ok",
        durations: Array.from({ length: 4 }, (_, row) =>
          Array.from({ length: 4 }, (_, column) => (row === column ? 0 : 600 + row * 10 + column)),
        ),
      }),
    } as Response);

    const result = await buildPlanRouting({
      pool: [
        { placeId: "a", name: "A", reviewsCount: 1000, rating: 4.5, types: ["museum"], primaryType: "museum", location: { lat: 26.9, lng: 75.8 } },
        { placeId: "b", name: "B", reviewsCount: 900, rating: 4.5, types: ["museum"], primaryType: "museum", location: { lat: 26.91, lng: 75.81 } },
        { placeId: "c", name: "C", reviewsCount: 800, rating: 4.5, types: ["park"], primaryType: "park", location: { lat: 26.92, lng: 75.82 } },
        { placeId: "d", name: "D", reviewsCount: 700, rating: 4.5, types: ["park"], primaryType: "park", location: { lat: 26.93, lng: 75.83 } },
      ],
      want: 4,
      interests: [],
      days: [
        { dayIndex: 0, quota: 2, availability: "full", startMinutes: 510 },
        { dayIndex: 1, quota: 2, availability: "full", startMinutes: 510 },
      ],
      pace: "Balanced",
      config: { ...routingConfig(), cacheSeconds: 0 },
      fetchImpl: fetchImpl as unknown as (url: string, init: RequestInit) => Promise<Response>,
    });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const url = String(fetchImpl.mock.calls[0][0]);
    expect(url).toContain("/table/v1/driving/");
    expect(result.routing?.matrix.ids).toHaveLength(4);
    expect(result.routing?.source).toBe("osrm");
    expect(result.placements.size).toBe(4);
  });

  it("still produces a routing record when OSRM fails", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error("offline"));
    const result = await buildPlanRouting({
      pool: [
        { placeId: "a", name: "A", reviewsCount: 10, rating: 4.5, types: [], primaryType: null, location: { lat: 26.9, lng: 75.8 } },
        { placeId: "b", name: "B", reviewsCount: 5, rating: 4.5, types: [], primaryType: null, location: { lat: 26.92, lng: 75.82 } },
      ],
      want: 2,
      interests: [],
      days: [{ dayIndex: 0, quota: 2, availability: "full", startMinutes: 510 }],
      pace: "Balanced",
      config: { ...routingConfig(), cacheSeconds: 0 },
      fetchImpl: fetchImpl as unknown as (url: string, init: RequestInit) => Promise<Response>,
    });
    expect(result.routing?.source).toBe("estimate");
    expect(result.osrmStatus).toBe("error");
    expect(result.days[0].stops).toHaveLength(2);
  });

  it("skips OSRM for a single place", async () => {
    const fetchImpl = vi.fn();
    const result = await buildPlanRouting({
      pool: [
        { placeId: "a", name: "A", reviewsCount: 10, rating: 4.5, types: [], primaryType: null, location: { lat: 26.9, lng: 75.8 } },
      ],
      want: 1,
      interests: [],
      days: [{ dayIndex: 0, quota: 1, availability: "full", startMinutes: 510 }],
      pace: "Balanced",
      fetchImpl: fetchImpl as unknown as (url: string, init: RequestInit) => Promise<Response>,
    });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(result.routing).toBeNull();
  });
});

describe("planned day routing", () => {
  function plannedDay(dayNumber: number, ids: string[]): PlannedDay {
    return {
      day: dayNumber,
      availability: "full",
      places: ids.map((id, index) => ({
        placeId: id,
        name: id.toUpperCase(),
        rank: index + 1,
        reviewsCount: 1000 - index,
        rating: 4.5,
        address: "",
        source: "google_places",
        generic: false,
        types: ["museum"],
        primaryType: "museum",
        location: charDistance(id, id),
      })),
      extras: [],
    };
  }

  it("keeps the places grouped into the routed days", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error("offline"));
    const planned = [plannedDay(1, ["a", "b"]), plannedDay(2, ["c", "d"])];
    const outcome = await applyDayRouting({
      planned,
      shape: [
        { day: 1, availability: "full", touristPlaces: 2, startMinutes: 510 },
        { day: 2, availability: "full", touristPlaces: 2, startMinutes: 510 },
      ],
      interests: [],
      pace: "Balanced",
      fetchImpl: fetchImpl as unknown as (url: string, init: RequestInit) => Promise<Response>,
    });

    const ids = outcome.days.flatMap((entry) => entry.places.map((place) => place.placeId));
    expect(ids.sort()).toEqual(["a", "b", "c", "d"]);
    expect(outcome.days.every((entry) => entry.places.length >= 1)).toBe(true);
  });

  it("keeps a generic extra without coordinates on its day", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error("offline"));
    const planned = plannedDay(1, ["a", "b"]);
    planned.extras = [
      {
        kind: "market",
        reason: "An evening wander.",
        name: "Browse a local market in the old town",
        generic: true,
        place: null,
      },
    ];

    const outcome = await applyDayRouting({
      planned: [planned],
      shape: [{ day: 1, availability: "full", touristPlaces: 2, startMinutes: 510 }],
      interests: [],
      pace: "Balanced",
      fetchImpl: fetchImpl as unknown as (url: string, init: RequestInit) => Promise<Response>,
    });

    expect(outcome.days[0].places).toHaveLength(2);
    expect(outcome.days[0].extras).toHaveLength(1);
    expect(outcome.days[0].extras[0].generic).toBe(true);
  });

  it("keeps a place without coordinates on its day", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error("offline"));
    const planned = plannedDay(1, ["a", "b"]);
    planned.places.push({
      placeId: "ai-fill",
      name: "AI Suggested Stop",
      rank: 9,
      reviewsCount: null,
      rating: null,
      address: "",
      source: "ai",
      generic: false,
      types: [],
      primaryType: null,
    });

    const outcome = await applyDayRouting({
      planned: [planned],
      shape: [{ day: 1, availability: "full", touristPlaces: 2, startMinutes: 510 }],
      interests: [],
      pace: "Balanced",
      fetchImpl: fetchImpl as unknown as (url: string, init: RequestInit) => Promise<Response>,
    });

    expect(outcome.days[0].places.map((place) => place.placeId)).toContain("ai-fill");
  });

  it("keeps a real sunset extra on its own day as the last stop", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error("offline"));
    const planned = plannedDay(2, ["a", "b"]);
    planned.extras = [
      {
        kind: "sunset",
        reason: "",
        name: "Sunset Point",
        generic: false,
        location: { lat: 26.95, lng: 75.85 },
        place: {
          placeId: "sunset",
          name: "Sunset Point",
          rank: 5,
          reviewsCount: 500,
          rating: 4.4,
          address: "",
          source: "google_places",
          generic: false,
        },
      },
    ];

    const outcome = await applyDayRouting({
      planned: [planned],
      shape: [{ day: 2, availability: "full", touristPlaces: 2, startMinutes: 510 }],
      interests: [],
      pace: "Balanced",
      fetchImpl: fetchImpl as unknown as (url: string, init: RequestInit) => Promise<Response>,
    });

    expect(outcome.days[0].extras).toHaveLength(1);
    expect(outcome.days[0].extras[0].place?.placeId).toBe("sunset");
    const optimised = outcome.optimised[0];
    expect(optimised.stops[optimised.stops.length - 1].id).toBe("sunset");
  });
});

describe("travel blocks and re-timing", () => {
  const matrix = buildTravelMatrix({
    ids: ["a", "b", "c"],
    coordinates: [
      { lat: 26.9, lng: 75.8 },
      { lat: 26.95, lng: 75.85 },
      { lat: 27, lng: 75.9 },
    ],
    seconds: [
      [0, 900, 1800],
      [900, 0, 900],
      [1800, 900, 0],
    ],
    config: { ...routingConfig(), timeFactor: 1.35, hopBufferMin: 5 },
  });

  const coordById = new Map([
    ["a", { lat: 26.9, lng: 75.8 }],
    ["b", { lat: 26.95, lng: 75.85 }],
    ["c", { lat: 27, lng: 75.9 }],
  ]);

  it("inserts a travel block between consecutive places and skips food/stay", () => {
    const items = [
      item({ id: "a", startTime: "09:00", endTime: "10:00", placeId: "a" }),
      item({ id: "b", startTime: "10:30", endTime: "11:30", placeId: "b" }),
      item({ id: "f", startTime: "13:00", endTime: "14:00", type: "food" }),
      item({ id: "c", startTime: "15:00", endTime: "16:00", placeId: "c" }),
    ];
    const withTravel = insertTravelBlocks({
      day: 1,
      items,
      matrix,
      coordById,
      matrixSource: "osrm",
    });
    const travel = withTravel.filter((entry) => entry.type === "travel");
    expect(travel).toHaveLength(1);
    expect(travel[0].fromId).toBe("a");
    expect(travel[0].toId).toBe("b");
    expect(travel[0].minutes).toBe(Math.ceil(15 * 1.35) + 5);
    expect(travel[0].travelSource).toBe("osrm");
    expect(withTravel.find((entry) => entry.id === "f")).toBeDefined();
  });

  it("marks a travel block between a place and a food stop as an estimate from the model text", () => {
    const items = [
      item({ id: "a", startTime: "09:00", endTime: "10:00", placeId: "a", travelTimeToNext: "12 min walk" }),
      item({ id: "f", startTime: "10:30", endTime: "11:30", type: "food" }),
    ];
    const withTravel = insertTravelBlocks({ day: 1, items, matrix, coordById, matrixSource: "osrm" });
    const travel = withTravel.find((entry) => entry.type === "travel");
    expect(travel?.travelSource).toBe("estimate");
    expect(travel?.minutes).toBe(12);
  });

  it("re-times the day from its start and adds travel durations", () => {
    const items = [
      item({ id: "a", startTime: "09:00", endTime: "10:00", placeId: "a" }),
      makeTravelItem({
        day: 1,
        fromId: "a",
        toId: "b",
        minutes: 25,
        source: "osrm",
        startTime: "10:00",
        endTime: "10:25",
      }),
      item({ id: "b", startTime: "10:25", endTime: "11:25", placeId: "b" }),
    ];
    const reTimed = retimeItems({ items, startMinutes: 9 * 60, openingHours: new Map() });
    expect(reTimed[0].startTime).toBe("09:00");
    expect(reTimed[1].startTime).toBe("10:00");
    expect(reTimed[1].endTime).toBe("10:25");
    expect(reTimed[2].startTime).toBe("10:25");
    expect(reTimed[2].endTime).toBe("11:25");
    expect(sumTravel(reTimed)).toBe(25);
  });

  it("waits for a place to open before starting the visit", () => {
    const items = [item({ id: "a", startTime: "08:00", endTime: "09:00", placeId: "a" })];
    const reTimed = retimeItems({
      items,
      startMinutes: 8 * 60,
      openingHours: new Map([["a", { opensAt: 10 * 60, closesAt: 18 * 60 }]]),
    });
    expect(reTimed[0].startTime).toBe("10:00");
    expect(reTimed[0].endTime).toBe("11:00");
  });

  it("restores the optimised stop order", () => {
    const items = [
      item({ id: "x", startTime: "09:00", endTime: "10:00", placeId: "x" }),
      item({ id: "y", startTime: "10:30", endTime: "11:30", placeId: "y" }),
      item({ id: "z", startTime: "12:00", endTime: "13:00", placeId: "z" }),
    ];
    const restored = restoreStopOrder(items, {
      dayIndex: 0,
      stops: [
        { id: "z", orderIndex: 0, hoursConflict: false, estimatedMinutes: 60, arrivalMinutes: 0, departureMinutes: 60 },
        { id: "x", orderIndex: 1, hoursConflict: false, estimatedMinutes: 60, arrivalMinutes: 60, departureMinutes: 120 },
        { id: "y", orderIndex: 2, hoursConflict: false, estimatedMinutes: 60, arrivalMinutes: 120, departureMinutes: 180 },
      ],
      travelMinutes: 0,
      visitMinutes: 180,
      dayTimeUsed: 180,
      availableMinutes: 600,
      startMinutes: 540,
    });
    expect(restored.map((entry) => entry.placeId)).toEqual(["z", "x", "y"]);
  });

  it("applies the whole pipeline to plan days", () => {
    const days = [
      day(1, [
        item({ id: "a", startTime: "09:00", endTime: "10:00", placeId: "a" }),
        item({ id: "b", startTime: "10:30", endTime: "11:30", placeId: "b" }),
      ]),
    ];
    const optimised: ReturnType<typeof optimiseRoutes>["days"] = [
      {
        dayIndex: 0,
        stops: [
          { id: "a", orderIndex: 0, hoursConflict: false, estimatedMinutes: 60, arrivalMinutes: 540, departureMinutes: 600 },
          { id: "b", orderIndex: 1, hoursConflict: false, estimatedMinutes: 60, arrivalMinutes: 600, departureMinutes: 660 },
        ],
        travelMinutes: 25,
        visitMinutes: 120,
        dayTimeUsed: 145,
        availableMinutes: 600,
        startMinutes: 540,
      },
    ];

    const result = applyRoutingToDays({
      days,
      optimised,
      matrix,
      matrixSource: "osrm",
      coordById,
      openingHours: new Map(),
      startMinutes: new Map([[1, 540]]),
    });

    expect(result.travelTotal).toBeGreaterThan(0);
    expect(result.days[0].dayTravelMinutes).toBe(result.travelTotal);
    expect(result.days[0].items.some((entry) => entry.type === "travel")).toBe(true);
  });
});

describe("optimiser with extras", () => {
  it("keeps a daytime extra locked to its day", () => {
    const config = { ...routingConfig(), optimizerBudgetMs: 500 };
    const matrix = buildTravelMatrix({
      ids: ["a", "b", "c", "mall"],
      coordinates: [
        { lat: 26.9, lng: 75.8 },
        { lat: 26.91, lng: 75.81 },
        { lat: 27.1, lng: 76.1 },
        { lat: 27.11, lng: 76.11 },
      ],
      seconds: [
        [0, 300, 2400, 2400],
        [300, 0, 2400, 2400],
        [2400, 2400, 0, 300],
        [2400, 2400, 300, 0],
      ],
      config,
    });
    const days: OptimiseDayInput[] = [
      { dayIndex: 0, quota: 1, availableMinutes: 900, startMinutes: 540, availability: "full" },
      { dayIndex: 1, quota: 1, availableMinutes: 900, startMinutes: 540, availability: "full" },
    ];
    const places = [
      { id: "a", name: "A", lat: 26.9, lng: 75.8, score: 0.9, visitMinutes: 60 },
      { id: "b", name: "B", lat: 26.91, lng: 75.81, score: 0.8, visitMinutes: 60 },
      { id: "c", name: "C", lat: 27.1, lng: 76.1, score: 0.7, visitMinutes: 60 },
      { id: "mall", name: "Mall", lat: 27.11, lng: 76.11, score: 0.6, visitMinutes: 60, lockedDay: 1, pin: "last" as const },
    ];
    const result = optimiseRoutes({ places, matrix, days, config });
    const dayTwo = result.days.find((entry) => entry.dayIndex === 1);
    expect(dayTwo?.stops.map((stop) => stop.id)).toContain("mall");
    expect(dayTwo?.stops[dayTwo.stops.length - 1].id).toBe("mall");
  });
});
