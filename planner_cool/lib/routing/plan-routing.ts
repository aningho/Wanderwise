import { availableMinutesFor, openingWindowFor, routingConfig, type RoutingConfig, visitMinutesFor } from "@/lib/routing/config";
import { getTravelMatrix } from "@/lib/routing/osrm-client";
import { storedMatrixFrom } from "@/lib/routing/matrix";
import { optimiseRoutes, type OptimisedDay, type OptimiseDayInput } from "@/lib/routing/optimizer";
import { selectPlaces, toRoutingPlace, type SelectablePlace } from "@/lib/routing/select";
import type { LatLng, PlanRouting, RoutingPlace, TravelMatrix } from "@/lib/routing/types";

export type RoutingPoolItem = {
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
};

export type RoutingDayInput = {
  dayIndex: number;
  quota: number;
  availability: "full" | "arrival" | "departure";
  startMinutes: number;
  arrivalMinutes?: number | null;
  departureMinutes?: number | null;
};

export type PlanRoutingResult = {
  routing: PlanRouting | null;
  days: OptimisedDay[];
  placements: Map<string, number>;
  dropped: RoutingPlace[];
  unused: string[];
  matrix: TravelMatrix | null;
  reasons: string[];
  osrmStatus: "ok" | "cached" | "coalesced" | "skip" | "error" | "rate_limited";
  matrixMs: number;
  optMs: number;
};

export type BuildPlanRoutingInput = {
  pool: RoutingPoolItem[];
  want: number;
  interests: string[];
  days: RoutingDayInput[];
  pace: string;
  config?: RoutingConfig;
  fetchImpl?: (url: string, init: RequestInit) => Promise<Response>;
  allowNetwork?: boolean;
};

export function buildDayInputs(input: {
  days: { day: number; availability: "full" | "arrival" | "departure"; quota: number }[];
  pace: string;
  arrivalMinutes?: number | null;
  departureMinutes?: number | null;
}): OptimiseDayInput[] {
  return input.days.map((day, index) => {
    const availableMinutes = availableMinutesFor({
      pace: input.pace,
      availability: day.availability,
      arrivalMinutes: day.availability === "arrival" ? input.arrivalMinutes : null,
      departureMinutes: day.availability === "departure" ? input.departureMinutes : null,
    });
    const startMinutes = day.availability === "arrival" && input.arrivalMinutes != null
      ? Math.max(8 * 60 + 30, input.arrivalMinutes + 60)
      : 8 * 60 + 30;
    return {
      dayIndex: index,
      quota: Math.max(0, day.quota),
      availableMinutes,
      startMinutes,
      availability: day.availability,
    };
  });
}

export async function buildPlanRouting(input: BuildPlanRoutingInput): Promise<PlanRoutingResult> {
  const config = input.config ?? routingConfig();
  const reasons: string[] = [];
  const startedAt = Date.now();

  const selectable: SelectablePlace[] = input.pool.map((item) => {
    const hours = openingWindowFor(item.openingHours);
    return {
      placeId: item.placeId,
      name: item.name,
      reviewsCount: item.reviewsCount,
      rating: item.rating,
      types: item.types,
      primaryType: item.primaryType,
      businessStatus: item.businessStatus,
      location: item.location,
      pin: item.pin,
      lockedDay: item.lockedDay,
      extraKind: item.extraKind,
      opensAt: hours.opensAt,
      closesAt: hours.closesAt,
    };
  });

  const selection = selectPlaces({
    places: selectable,
    want: input.want,
    interests: input.interests,
    config,
  });

  const places: RoutingPlace[] = selection.selected.map((item) =>
    toRoutingPlace(item, item.score, visitMinutesFor({
      name: item.name,
      types: item.types,
      primaryType: item.primaryType,
      extraKind: item.extraKind,
    })),
  );

  if (places.length <= 1) {
    reasons.push(places.length === 0 ? "No places with coordinates; routing skipped." : "One place; routing skipped.");
    return {
      routing: null,
      days: [],
      placements: new Map(),
      dropped: [],
      unused: input.pool.map((item) => item.placeId),
      matrix: null,
      reasons,
      osrmStatus: "skip",
      matrixMs: 0,
      optMs: 0,
    };
  }

  const ids = places.map((place) => place.id);
  const coordinates = places.map((place) => ({ lat: place.lat, lng: place.lng }));

  const matrixStartedAt = Date.now();
  const outcome = await getTravelMatrix({
    ids,
    coordinates,
    config,
    fetchImpl: input.fetchImpl,
    allowNetwork: input.allowNetwork,
  });
  const matrixMs = Date.now() - matrixStartedAt;
  const matrix = outcome.matrix;

  const optimised = optimiseRoutes({
    places,
    matrix,
    days: buildDayInputs({
      days: input.days.map((day) => ({
        day: day.dayIndex + 1,
        availability: day.availability,
        quota: day.quota,
      })),
      pace: input.pace,
      arrivalMinutes: input.days[0]?.arrivalMinutes ?? null,
      departureMinutes: input.days[input.days.length - 1]?.departureMinutes ?? null,
    }).map((day, index) => ({
      ...day,
      startMinutes: input.days[index]?.startMinutes ?? day.startMinutes,
      availableMinutes: availableMinutesFor({
        pace: input.pace,
        availability: input.days[index]?.availability ?? "full",
        arrivalMinutes: input.days[index]?.arrivalMinutes ?? null,
        departureMinutes: input.days[index]?.departureMinutes ?? null,
      }),
    })),
    config,
  });

  const placements = new Map<string, number>();
  for (const day of optimised.days) {
    for (const stop of day.stops) placements.set(stop.id, day.dayIndex);
  }

  const routing: PlanRouting = {
    source: matrix.source,
    timeFactor: matrix.timeFactor,
    matrix: storedMatrixFrom(matrix),
    generatedAt: new Date().toISOString(),
  };

  const totalMs = Date.now() - startedAt;
  if (totalMs > config.totalBudgetMs) {
    reasons.push("Routing used the time budget; estimates are available.");
  }

  return {
    routing,
    days: optimised.days,
    placements,
    dropped: optimised.dropped,
    unused: selection.backups.map((place) => place.placeId),
    matrix,
    reasons,
    osrmStatus: outcome.reason,
    matrixMs,
    optMs: optimised.optMs,
  };
}
