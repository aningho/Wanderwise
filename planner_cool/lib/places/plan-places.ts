import { normalizeName } from "@/lib/places/clean";
import { toPublicPlace } from "@/lib/places/build-plan";
import type { PlannedDay, PlacePoolItem } from "@/lib/places/types";
import type { DayPlan, ItineraryItem, PlanPlace, TripPlanContent } from "@/lib/schemas/plan";

export type AllowedStop = {
  key: string;
  name: string;
  place: PlacePoolItem | null;
  generic: boolean;
  extraKind?: string;
};

export function stopKey(name: string): string {
  return normalizeName(name);
}

export function allowedStopsForDay(day: PlannedDay): AllowedStop[] {
  const stops: AllowedStop[] = [];
  for (const place of day.places) {
    stops.push({
      key: stopKey(place.name),
      name: place.name,
      place,
      generic: false,
    });
  }
  for (const extra of day.extras) {
    stops.push({
      key: stopKey(extra.name),
      name: extra.name,
      place: extra.place
        ? { ...extra.place, types: [], primaryType: null }
        : null,
      generic: extra.generic,
      extraKind: extra.kind,
    });
  }
  return stops;
}

export function placePayloadFor(day: PlannedDay) {
  return {
    day: day.day,
    availability: day.availability,
    touristPlaces: day.places.map((place) => ({
      placeId: place.placeId,
      name: place.name,
      address: place.address,
      rating: place.rating,
      reviewsCount: place.reviewsCount,
      openingHours: place.openingHours ?? null,
    })),
    extras: day.extras.map((extra) => ({
      kind: extra.kind,
      name: extra.name,
      generic: extra.generic,
      reason: extra.reason,
    })),
  };
}

function daytimeItem(
  day: number,
  place: PlacePoolItem,
  start: string,
  end: string,
): ItineraryItem {
  return {
    id: `placed-${day}-${place.placeId.replace(/[^a-zA-Z0-9]/g, "").slice(-8)}`,
    startTime: start,
    endTime: end,
    place: place.name,
    type: "attraction",
    lat: null,
    lng: null,
    travelTimeToNext: null,
    transportMode: "Walking",
    cost: { amount: 0, currency: "INR", kind: "estimate" },
    tip: "A real place from the provided Google Places list. Confirm opening hours before you go.",
    alternatives: [],
    placeId: place.placeId,
    generic: false,
  };
}

export function applyKnownPlaceMetadata(
  day: DayPlan,
  stops: AllowedStop[],
): DayPlan {
  const byKey = new Map(stops.map((stop) => [stop.key, stop]));
  return {
    ...day,
    items: day.items.map((item) => {
      if (item.type !== "attraction") return item;
      const match = byKey.get(stopKey(item.place));
      if (!match) return item;
      return {
        ...item,
        place: match.name,
        placeId: match.place?.placeId,
        generic: match.generic,
        rank: match.place?.rank ?? null,
        reviewsCount: match.place?.reviewsCount ?? null,
        rating: match.place?.rating ?? null,
        source: match.place ? "google_places" : undefined,
        lat: null,
        lng: null,
      };
    }),
  };
}

export function enforcePlaceStopRules(
  content: TripPlanContent,
  planned: PlannedDay[],
  ageRule: "kids" | "seniors" | "adults",
  options: { strictDay?: boolean } = {},
): { content: TripPlanContent; problems: string[] } {
  const problems: string[] = [];
  const allowed = new Map<string, { day: number; name: string }>();
  for (const day of planned) {
    for (const place of day.places) allowed.set(place.placeId, { day: day.day, name: place.name });
    for (const extra of day.extras) {
      if (extra.place) allowed.set(extra.place.placeId, { day: day.day, name: extra.place.name });
    }
  }
  const strictDay = options.strictDay ?? true;
  const seenIds = new Map<string, number>();
  const seenNames = new Map<string, number>();

  const days = content.days.map((day) => {
    const items = day.items.filter((item) => {
      if (item.type !== "attraction") return true;
      const expected = item.placeId ? allowed.get(item.placeId) : undefined;
      if (item.placeId && !expected) {
        problems.push(`Day ${day.day}: unknown place id ${item.placeId}.`);
        return false;
      }
      if (expected && strictDay && expected.day !== day.day) {
        problems.push(
          `Day ${day.day}: ${item.place} belongs to day ${expected.day} and was removed.`,
        );
        return false;
      }
      if (item.placeId) {
        const previous = seenIds.get(item.placeId);
        if (previous !== undefined) {
          problems.push(`Day ${day.day}: ${item.place} repeats a place from day ${previous}.`);
          return false;
        }
        seenIds.set(item.placeId, day.day);
      }
      const nameKey = stopKey(item.place);
      const previousName = seenNames.get(nameKey);
      if (previousName !== undefined) {
        problems.push(`Day ${day.day}: "${item.place}" repeats a place from day ${previousName}.`);
        return false;
      }
      seenNames.set(nameKey, day.day);
      if (ageRule !== "adults" && /\b(bar|pub|club|nightclub|cocktail|brewery)\b/i.test(item.place)) {
        problems.push(`Day ${day.day}: "${item.place}" is nightlife but the age rule forbids it.`);
        return false;
      }
      return true;
    });
    return { ...day, items };
  });

  return { content: { ...content, days }, problems };
}

export function fillDayFromPlan(day: DayPlan, planned: PlannedDay): DayPlan {
  const present = new Set(
    day.items.filter((item) => item.type === "attraction").map((item) => stopKey(item.place)),
  );
  const missing = planned.places.filter((place) => !present.has(stopKey(place.name)));

  const items = [...day.items];
  const slots = ["15:00", "17:30", "11:30", "09:30", "14:30", "16:00", "12:30", "18:30"];
  missing.forEach((place, index) => {
    const start = slots[index % slots.length];
    const [hour, minute] = start.split(":").map(Number);
    const endMinutes = hour * 60 + minute + 60;
    const end = `${String(Math.floor(endMinutes / 60)).padStart(2, "0")}:${String(endMinutes % 60).padStart(2, "0")}`;
    items.push(daytimeItem(day.day, place, start, end));
    present.add(stopKey(place.name));
  });

  const target = planned.places.length;
  const attractionCount = items.filter((item) => item.type === "attraction").length;
  if (attractionCount < target) {
    const usedIds = new Set(
      items.filter((item) => item.type === "attraction" && item.placeId).map((item) => item.placeId),
    );
    for (const place of planned.places) {
      if (items.filter((item) => item.type === "attraction").length >= target) break;
      if (usedIds.has(place.placeId)) continue;
      if (present.has(stopKey(place.name))) continue;
      const start = slots[items.length % slots.length];
      const [hour, minute] = start.split(":").map(Number);
      const endMinutes = hour * 60 + minute + 60;
      const end = `${String(Math.floor(endMinutes / 60)).padStart(2, "0")}:${String(endMinutes % 60).padStart(2, "0")}`;
      items.push(daytimeItem(day.day, place, start, end));
      present.add(stopKey(place.name));
    }
  }

  return {
    ...day,
    items: items.sort((a, b) => a.startTime.localeCompare(b.startTime)),
  };
}

export function collectPlanPlaces(content: TripPlanContent): PlanPlace[] {
  return content.days.flatMap((day) =>
    day.items
      .filter((item) => item.type === "attraction" && item.placeId)
      .map((item) => ({
        placeId: item.placeId as string,
        name: item.place,
        rank: null,
        reviewsCount: null,
        rating: null,
        address: "",
        source: "google_places",
        generic: item.generic ?? false,
      })),
  );
}

export function publicBackups(backups: PlacePoolItem[]) {
  return backups.map(toPublicPlace);
}
