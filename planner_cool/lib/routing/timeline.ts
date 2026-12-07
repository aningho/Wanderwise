import type { ItineraryItem } from "@/lib/schemas/plan";
import type { LatLng, TravelMatrix } from "@/lib/routing/types";

export type TravelSource = "osrm" | "estimate";

const NON_ANCHOR_TYPES = new Set<ItineraryItem["type"]>(["stay", "transport"]);

export function itemStartMinutes(item: ItineraryItem): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(item.startTime.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function minutesToClock(minutes: number): string {
  const total = ((Math.round(minutes) % (24 * 60)) + 24 * 60) % (24 * 60);
  const hour = Math.floor(total / 60);
  const minute = total % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function itemDurationMinutes(item: ItineraryItem): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(item.endTime.trim());
  if (!match) return 0;
  const end = Number(match[1]) * 60 + Number(match[2]);
  const start = itemStartMinutes(item);
  if (start === null) return 0;
  const duration = end - start;
  return duration > 0 ? duration : duration + 24 * 60;
}

export function travelItemId(day: number, fromId: string, toId: string): string {
  return `travel-d${day}-${fromId}-${toId}`.replace(/[^a-zA-Z0-9-]/g, "").slice(0, 80);
}

export function makeTravelItem(input: {
  day: number;
  fromId: string;
  toId: string;
  minutes: number;
  source: TravelSource;
  startTime: string;
  endTime: string;
}): ItineraryItem {
  return {
    id: travelItemId(input.day, input.fromId, input.toId),
    startTime: input.startTime,
    endTime: input.endTime,
    place: "Drive",
    type: "travel",
    lat: null,
    lng: null,
    travelTimeToNext: null,
    transportMode: "Drive",
    cost: { amount: 0, currency: "INR", kind: "estimate" },
    tip: "",
    alternatives: [],
    fromId: input.fromId,
    toId: input.toId,
    minutes: input.minutes,
    mode: "drive",
    travelSource: input.source,
  };
}

export function parseEstimateMinutes(text: string | null | undefined): number | null {
  if (!text) return null;
  const match = /(\d{1,3})\s*(?:min|mins|minutes)/i.exec(text);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) && value >= 0 && value <= 300 ? value : null;
}

export function insertTravelBlocks(input: {
  day: number;
  items: ItineraryItem[];
  matrix: TravelMatrix;
  coordById: Map<string, LatLng>;
  matrixSource: "osrm" | "mixed" | "estimate";
}): ItineraryItem[] {
  const ordered = [...input.items].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const result: ItineraryItem[] = [];

  for (let index = 0; index < ordered.length; index += 1) {
    const item = ordered[index];
    result.push(item);
    const next = ordered[index + 1];
    if (!next) continue;
    if (item.type === "travel" || next.type === "travel") continue;
    if (NON_ANCHOR_TYPES.has(item.type) || NON_ANCHOR_TYPES.has(next.type)) continue;

    const fromCoord = item.placeId ? input.coordById.get(item.placeId) : undefined;
    const toCoord = next.placeId ? input.coordById.get(next.placeId) : undefined;

    let hop: { minutes: number; source: TravelSource } | null = null;

    if (fromCoord && toCoord && item.placeId && next.placeId) {
      const fromIndex = input.matrix.ids.indexOf(item.placeId);
      const toIndex = input.matrix.ids.indexOf(next.placeId);
      if (fromIndex >= 0 && toIndex >= 0) {
        const minutes = input.matrix.t[fromIndex * input.matrix.size + toIndex];
        if (Number.isFinite(minutes) && minutes > 0) {
          hop = {
            minutes: Math.max(1, Math.round(minutes)),
            source: input.matrixSource === "osrm" ? "osrm" : "estimate",
          };
        }
      }
    }

    if (!hop) {
      const estimate = parseEstimateMinutes(item.travelTimeToNext);
      if (estimate === null || estimate === 0) continue;
      hop = { minutes: estimate, source: "estimate" };
    }

    const start = (itemStartMinutes(item) ?? 0) + itemDurationMinutes(item);
    result.push(
      makeTravelItem({
        day: input.day,
        fromId: item.placeId ?? item.id,
        toId: next.placeId ?? next.id,
        minutes: hop.minutes,
        source: hop.source,
        startTime: minutesToClock(start),
        endTime: minutesToClock(start + hop.minutes),
      }),
    );
  }

  return result;
}

export function retimeItems(input: {
  items: ItineraryItem[];
  startMinutes: number;
  openingHours: Map<string, { opensAt: number | null; closesAt: number | null }>;
}): ItineraryItem[] {
  const ordered = [...input.items].sort((a, b) => a.startTime.localeCompare(b.startTime));
  let cursor = input.startMinutes;
  const result: ItineraryItem[] = [];

  for (const item of ordered) {
    const duration = Math.max(0, itemDurationMinutes(item));

    if (item.type === "travel") {
      const minutes = Math.max(0, item.minutes ?? duration);
      result.push({
        ...item,
        startTime: minutesToClock(cursor),
        endTime: minutesToClock(cursor + minutes),
        minutes,
      });
      cursor += minutes;
      continue;
    }

    let start = cursor;
    if (NON_ANCHOR_TYPES.has(item.type)) {
      const own = itemStartMinutes(item);
      if (own !== null && own > cursor) start = own;
    }

    const hours = item.placeId ? input.openingHours.get(item.placeId) : undefined;
    if (hours?.opensAt != null && start < hours.opensAt) start = hours.opensAt;

    const end = start + duration;
    result.push({ ...item, startTime: minutesToClock(start), endTime: minutesToClock(end) });
    cursor = end;
  }

  return result;
}

export function sumTravel(items: ItineraryItem[]): number {
  return items
    .filter((item) => item.type === "travel")
    .reduce((sum, item) => sum + (item.minutes ?? 0), 0);
}

export function estimateMinutesLabel(minutes: number): string {
  const rounded = Math.max(1, Math.round(minutes));
  if (rounded < 60) return `${rounded} min`;
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}
