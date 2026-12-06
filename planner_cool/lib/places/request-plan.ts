import type { DayShape, TripShape } from "@/lib/places/types";

export const CAPACITY_BY_PACE: Record<"Relaxed" | "Balanced" | "Packed", number> = {
  Relaxed: 3,
  Balanced: 4,
  Packed: 5,
};

export const ARRIVAL_DEPARTURE_CAPACITY = 2;
export const MAX_EXTRAS_PER_DAY = 2;

export type RequestPlan = {
  want: number;
  buffer: number;
  targetPoolSize: number;
  firstPageSize: number;
  secondPageAllowed: true;
  maxRequests: number;
};

export const GOOGLE_PAGE_SIZE = 20;

export function safetyBuffer(want: number): number {
  return Math.min(6, Math.max(2, Math.ceil(want * 0.25)));
}

export function planPlaceRequests(want: number, maxRequests: number): RequestPlan {
  const target = Math.max(0, Math.round(want));
  const buffer = target > 0 ? safetyBuffer(target) : 0;
  return {
    want: target,
    buffer,
    targetPoolSize: target + buffer,
    firstPageSize: Math.min(GOOGLE_PAGE_SIZE, target + buffer),
    secondPageAllowed: true,
    maxRequests: Math.max(0, maxRequests),
  };
}

export function clampShapeTouristCount(
  touristPlaces: number,
  extrasCount: number,
  capacity: number,
): number {
  const allowed = Math.max(0, capacity - extrasCount);
  const withMinimum = Math.max(1, Math.round(touristPlaces));
  return Math.max(0, Math.min(withMinimum, allowed));
}

export function capacityForDay(shape: Pick<DayShape, "availability">, pace: string): number {
  if (shape.availability !== "full") return ARRIVAL_DEPARTURE_CAPACITY;
  if (pace === "Relaxed" || pace === "Packed") return CAPACITY_BY_PACE[pace];
  return CAPACITY_BY_PACE.Balanced;
}

export function touristWant(shape: TripShape): number {
  return shape.days.reduce((sum, day) => sum + day.touristPlaces, 0);
}
