import { buildPlanRouting, type PlanRoutingResult } from "@/lib/routing/plan-routing";
import type { OptimisedDay } from "@/lib/routing/optimizer";
import type { LatLng, RoutingPlace } from "@/lib/routing/types";
import type { PlannedDay, PlacePoolItem, ResolvedExtra } from "@/lib/places/types";
import type { PlanRouting } from "@/lib/routing/types";
import { visitMinutesFor } from "@/lib/routing/config";

export type RoutableDay = {
  day: number;
  availability: "full" | "arrival" | "departure";
  touristPlaces: number;
  startMinutes: number;
};

export type DayRoutingOutcome = {
  days: PlannedDay[];
  routing: PlanRouting | null;
  optimised: OptimisedDay[];
  placements: Map<string, number>;
  matrix: PlanRoutingResult["matrix"];
  dropped: RoutingPlace[];
  unusedIds: string[];
  coordById: Map<string, LatLng>;
  log: {
    n: number;
    days: number;
    source: "osrm" | "mixed" | "estimate" | "skip";
    matrixMs: number;
    optMs: number;
    travelTotal: number;
  };
};

function pinForExtra(kind: string): "first" | "last" | undefined {
  if (kind === "sunrise") return "first";
  if (kind === "sunset" || kind === "nightlife" || kind === "night_market" || kind === "family_night") {
    return "last";
  }
  return undefined;
}

export async function applyDayRouting(input: {
  planned: PlannedDay[];
  shape: RoutableDay[];
  interests: string[];
  pace: string;
  fetchImpl?: (url: string, init: RequestInit) => Promise<Response>;
  allowNetwork?: boolean;
}): Promise<DayRoutingOutcome> {
  const coordById = new Map<string, LatLng>();
  const placesById = new Map<string, PlacePoolItem>();
  const extrasById = new Map<string, ResolvedExtra>();

  const pool = [] as {
    placeId: string;
    name: string;
    reviewsCount: number | null;
    rating: number | null;
    types: string[];
    primaryType: string | null;
    businessStatus?: string | null;
    location?: LatLng;
    openingHours?: string[];
    extraKind?: string;
    pin?: "first" | "last";
    lockedDay?: number;
  }[];

  let want = 0;
  for (const day of input.planned) {
    for (const place of day.places) {
      placesById.set(place.placeId, place);
      want += 1;
      if (!place.location) continue;
      coordById.set(place.placeId, place.location);
      pool.push({
        placeId: place.placeId,
        name: place.name,
        reviewsCount: place.reviewsCount,
        rating: place.rating,
        types: place.types,
        primaryType: place.primaryType,
        businessStatus: place.businessStatus,
        location: place.location,
        openingHours: place.openingHours,
      });
    }
    for (const extra of day.extras) {
      if (!extra.place) continue;
      extrasById.set(extra.place.placeId, extra);
      if (!extra.location) continue;
      coordById.set(extra.place.placeId, extra.location);
      pool.push({
        placeId: extra.place.placeId,
        name: extra.name,
        reviewsCount: extra.place.reviewsCount,
        rating: extra.place.rating,
        types: [],
        primaryType: null,
        location: extra.location,
        extraKind: extra.kind,
        pin: pinForExtra(extra.kind),
        lockedDay: day.day - 1,
      });
      want += 1;
    }
  }

  const result = await buildPlanRouting({
    pool,
    want,
    interests: input.interests,
    days: input.shape.map((day) => ({
      dayIndex: day.day - 1,
      quota: Math.max(0, day.touristPlaces),
      availability: day.availability,
      startMinutes: day.startMinutes,
    })),
    pace: input.pace,
    fetchImpl: input.fetchImpl,
    allowNetwork: input.allowNetwork,
  });

  const travelTotal = result.days.reduce((sum, day) => sum + day.travelMinutes, 0);

  const routedIds = new Set(result.placements.keys());
  const days = input.planned.map((plannedDay, index) => {
    const optimised = result.days.find((day) => day.dayIndex === index);
    const grouped = optimised
      ? groupStopsIntoDay(plannedDay, optimised.stops.map((stop) => stop.id), placesById, extrasById)
      : plannedDay;

    const keptPlaces = new Set(grouped.places.map((place) => place.placeId));
    const unroutedPlaces = plannedDay.places.filter(
      (place) => !routedIds.has(place.placeId) && !keptPlaces.has(place.placeId),
    );

    const keptExtraIds = new Set(
      grouped.extras
        .map((extra) => extra.place?.placeId)
        .filter((id): id is string => Boolean(id)),
    );
    const unroutedExtras = plannedDay.extras.filter((extra) => {
      if (!extra.place) return true;
      if (routedIds.has(extra.place.placeId)) return false;
      return !keptExtraIds.has(extra.place.placeId);
    });

    return {
      ...grouped,
      places: [...grouped.places, ...unroutedPlaces],
      extras: [...grouped.extras, ...unroutedExtras],
    };
  });

  return {
    days,
    routing: result.routing,
    optimised: result.days,
    placements: result.placements,
    matrix: result.matrix,
    dropped: result.dropped,
    unusedIds: result.unused,
    coordById,
    log: {
      n: pool.length,
      days: input.shape.length,
      source: result.osrmStatus === "skip" ? "skip" : result.routing?.source ?? "estimate",
      matrixMs: result.matrixMs,
      optMs: result.optMs,
      travelTotal,
    },
  };
}

function groupStopsIntoDay(
  plannedDay: PlannedDay,
  orderedIds: string[],
  placesById: Map<string, PlacePoolItem>,
  extrasById: Map<string, ResolvedExtra>,
): PlannedDay {
  const places: PlacePoolItem[] = [];
  const extras: ResolvedExtra[] = [];

  const addPlace = (place: PlacePoolItem | undefined) => {
    if (!place) return;
    if (places.some((candidate) => candidate.placeId === place.placeId)) return;
    places.push(place);
  };

  const addExtra = (extra: ResolvedExtra | undefined) => {
    if (!extra) return;
    if (extras.some((candidate) => candidate.place?.placeId === extra.place?.placeId && extra.place)) return;
    extras.push(extra);
  };

  for (const id of orderedIds) {
    addPlace(placesById.get(id));
    addExtra(extrasById.get(id));
  }

  return {
    ...plannedDay,
    places,
    extras: sortExtras(extras, orderedIds),
  };
}

function sortExtras(extras: ResolvedExtra[], orderedIds: string[]): ResolvedExtra[] {
  return [...extras].sort((a, b) => {
    const aIndex = a.place ? orderedIds.indexOf(a.place.placeId) : Number.MAX_SAFE_INTEGER;
    const bIndex = b.place ? orderedIds.indexOf(b.place.placeId) : Number.MAX_SAFE_INTEGER;
    return aIndex - bIndex;
  });
}

export function visitMinutesForPlace(place: PlacePoolItem, extraKind?: string): number {
  return visitMinutesFor({
    name: place.name,
    types: place.types,
    primaryType: place.primaryType,
    extraKind,
  });
}

export function coordinateFor(
  placeId: string,
  coordById: Map<string, LatLng>,
): LatLng | null {
  return coordById.get(placeId) ?? null;
}
