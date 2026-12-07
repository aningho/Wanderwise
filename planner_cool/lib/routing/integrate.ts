import type { DayPlan, ItineraryItem } from "@/lib/schemas/plan";
import type { OptimisedDay } from "@/lib/routing/optimizer";
import {
  insertTravelBlocks,
  itemDurationMinutes,
  itemStartMinutes,
  minutesToClock,
  makeTravelItem,
  parseEstimateMinutes,
  retimeItems,
  sumTravel,
} from "@/lib/routing/timeline";
import type { LatLng, TravelMatrix } from "@/lib/routing/types";

export function restoreStopOrder(items: ItineraryItem[], optimised: OptimisedDay | undefined): ItineraryItem[] {
  if (!optimised || optimised.stops.length === 0) return items;
  const rank = new Map(optimised.stops.map((stop) => [stop.id, stop.orderIndex]));
  const attractions = items.filter((candidate) => candidate.type === "attraction");
  if (attractions.length <= 1) return items;

  const known = attractions
    .filter((candidate) => candidate.placeId && rank.has(candidate.placeId))
    .sort((a, b) => (rank.get(a.placeId as string) ?? 0) - (rank.get(b.placeId as string) ?? 0));

  const unknown = attractions.filter(
    (candidate) => !candidate.placeId || !rank.has(candidate.placeId),
  );

  const ordered = [...unknown, ...known];
  let cursor = 0;
  return items.map((candidate) => {
    if (candidate.type !== "attraction") return candidate;
    const next = ordered[cursor];
    cursor += 1;
    return next ?? candidate;
  });
}

export function applyRoutingToDays(input: {
  days: DayPlan[];
  optimised: OptimisedDay[];
  matrix: TravelMatrix;
  matrixSource: "osrm" | "mixed" | "estimate";
  coordById: Map<string, LatLng>;
  openingHours: Map<string, { opensAt: number | null; closesAt: number | null }>;
  startMinutes: Map<number, number>;
}): { days: DayPlan[]; travelTotal: number } {
  const byDayNumber = new Map(
    input.optimised.map((day) => [day.dayIndex + 1, day]),
  );

  let travelTotal = 0;

  const days = input.days.map((day) => {
    const optimised = byDayNumber.get(day.day);
    const orderedItems = optimised
      ? restoreStopOrder(day.items, optimised)
      : [...day.items].sort((a, b) => a.startTime.localeCompare(b.startTime));

    const withTravel = insertTravelBlocks({
      day: day.day,
      items: orderedItems,
      matrix: input.matrix,
      coordById: input.coordById,
      matrixSource: input.matrixSource,
    });

    const reTimed = retimeItems({
      items: withTravel,
      startMinutes: input.startMinutes.get(day.day) ?? 8 * 60 + 30,
      openingHours: input.openingHours,
    });

    const dayTravel = sumTravel(reTimed);
    travelTotal += dayTravel;

    return {
      ...day,
      items: reTimed.map((item, index) => ({ ...item, orderIndex: index })),
      dayTravelMinutes: dayTravel,
    };
  });

  return { days, travelTotal };
}

export function stripPlanItemLocation(items: ItineraryItem[]): ItineraryItem[] {
  return items.map((item) =>
    item.lat === null && item.lng === null ? item : { ...item, lat: null, lng: null },
  );
}

export function rebuildDayWithStoredMatrix(input: {
  day: DayPlan;
  matrix: TravelMatrix | null;
  source: "osrm" | "mixed" | "estimate";
}): DayPlan {
  const baseItems = input.day.items
    .filter((item) => item.type !== "travel")
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  if (!input.matrix) {
    return {
      ...input.day,
      items: baseItems.map((item, index) => ({ ...item, orderIndex: index })),
      dayTravelMinutes: 0,
    };
  }

  const fromIndex = (placeId: string | undefined) =>
    placeId ? input.matrix?.ids.indexOf(placeId) ?? -1 : -1;

  const items: ItineraryItem[] = [];

  for (let index = 0; index < baseItems.length; index += 1) {
    const item = baseItems[index];
    items.push(item);
    const next = baseItems[index + 1];
    if (!next) continue;
    if (item.type === "stay" || next.type === "stay") continue;
    if (item.type === "transport" || next.type === "transport") continue;

    const from = fromIndex(item.placeId);
    const to = fromIndex(next.placeId);

    if (from < 0 || to < 0) {
      const estimate = parseEstimateMinutes(item.travelTimeToNext);
      if (estimate === null || estimate === 0) continue;
      const start = (itemStartMinutes(item) ?? 0) + itemDurationMinutes(item);
      items.push(
        makeTravelItem({
          day: input.day.day,
          fromId: item.placeId ?? item.id,
          toId: next.placeId ?? next.id,
          minutes: estimate,
          source: "estimate",
          startTime: minutesToClock(start),
          endTime: minutesToClock(start + estimate),
        }),
      );
      continue;
    }

    const minutes = input.matrix.t[from * input.matrix.size + to];
    if (!Number.isFinite(minutes) || minutes <= 0) continue;

    const start = (itemStartMinutes(item) ?? 0) + itemDurationMinutes(item);
    const hop = Math.max(1, Math.round(minutes));
    items.push(
      makeTravelItem({
        day: input.day.day,
        fromId: item.placeId ?? item.id,
        toId: next.placeId ?? next.id,
        minutes: hop,
        source: input.source === "osrm" ? "osrm" : "estimate",
        startTime: minutesToClock(start),
        endTime: minutesToClock(start + hop),
      }),
    );
  }

  const reTimed = retimeItems({
    items,
    startMinutes: baseItems.length ? (itemStartMinutes(baseItems[0]) ?? 8 * 60 + 30) : 8 * 60 + 30,
    openingHours: new Map(),
  });

  return {
    ...input.day,
    items: reTimed.map((item, index) => ({ ...item, orderIndex: index })),
    dayTravelMinutes: sumTravel(reTimed),
  };
}
