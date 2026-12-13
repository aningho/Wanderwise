import type { PlacePoolItem, PlannedDay } from "@/lib/places/types";

export type DiscoveryMode = "famous" | "balanced" | "gems";
export type PlaceTier = "anchor" | "gem";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function popularity(place: PlacePoolItem, pool: PlacePoolItem[]): number {
  const counts = pool
    .map((item) => item.reviewsCount ?? 0)
    .filter((count) => count > 0);
  const max = counts.length ? Math.max(...counts) : 0;
  if (!max) return 0.5;
  return clamp((place.reviewsCount ?? 0) / max, 0, 1);
}

export function gemScore(place: PlacePoolItem, pool: PlacePoolItem[]): number {
  const rating = place.rating ?? 0;
  return clamp((rating - 4.3) / 0.6, 0, 1) * (1 - Math.sqrt(popularity(place, pool)));
}

function reviewPercentile(pool: PlacePoolItem[], share: number): number {
  const counts = pool
    .map((place) => place.reviewsCount ?? 0)
    .sort((a, b) => a - b);
  if (!counts.length) return 0;
  const index = Math.min(counts.length - 1, Math.floor((counts.length - 1) * share));
  return counts[index];
}

export function tierForPlace(place: PlacePoolItem, pool: PlacePoolItem[]): PlaceTier {
  const threshold = reviewPercentile(pool, 0.4);
  if ((place.rating ?? 0) >= 4.4 && (place.reviewsCount ?? 0) <= threshold) {
    return "gem";
  }
  return "anchor";
}

export function sortPoolForDiscovery(
  pool: PlacePoolItem[],
  mode: DiscoveryMode,
): PlacePoolItem[] {
  const popular = [...pool].sort(
    (a, b) => (b.reviewsCount ?? 0) - (a.reviewsCount ?? 0),
  );
  if (mode === "famous") {
    return [...pool].sort(
      (a, b) => (a.rank ?? Number.MAX_SAFE_INTEGER) - (b.rank ?? Number.MAX_SAFE_INTEGER),
    );
  }

  const anchors = popular.slice(0, mode === "gems" ? 1 : 2);
  const anchorIds = new Set(anchors.map((place) => place.placeId));
  const gems = [...pool]
    .filter((place) => !anchorIds.has(place.placeId))
    .sort((a, b) => gemScore(b, pool) - gemScore(a, pool));

  return [...anchors, ...gems];
}

export function annotateDiscovery(
  pool: PlacePoolItem[],
  mode: DiscoveryMode,
): PlacePoolItem[] {
  const sorted = sortPoolForDiscovery(pool, mode);
  return sorted.map((place) => ({
    ...place,
    tier: tierForPlace(place, pool),
  }));
}

export function hiddenGemQuery(city: string): string {
  return `hidden gems and lesser-known attractions in ${city}`;
}

export function gemCount(pool: PlacePoolItem[]): number {
  return pool.filter((place) => tierForPlace(place, pool) === "gem").length;
}

export function balanceDayTiers(days: PlannedDay[], mode: DiscoveryMode): PlannedDay[] {
  if (mode === "famous") return days;
  const next = days.map((day) => ({ ...day, places: [...day.places] }));

  for (const day of next) {
    if (!day.places.length || day.places.some((place) => place.tier === "gem")) continue;
    const donor = next.find(
      (candidate) =>
        candidate.day !== day.day &&
        candidate.places.filter((place) => place.tier === "gem").length > 1,
    );
    if (!donor) continue;
    const gemIndex = donor.places.findIndex((place) => place.tier === "gem");
    const swapIndex = day.places.reduce((best, place, index) => {
      if (place.tier === "gem") return best;
      if (best < 0) return index;
      return (place.reviewsCount ?? 0) < (day.places[best].reviewsCount ?? 0) ? index : best;
    }, -1);
    if (gemIndex < 0 || swapIndex < 0) continue;
    const gem = donor.places[gemIndex];
    donor.places[gemIndex] = day.places[swapIndex];
    day.places[swapIndex] = gem;
  }

  const firstFull = next.find((day) => day.availability === "full" && day.places.length);
  if (firstFull && !firstFull.places.some((place) => place.tier === "anchor")) {
    const donor = next.find(
      (candidate) =>
        candidate.day !== firstFull.day &&
        candidate.places.length > 1 &&
        candidate.places.some((place) => place.tier === "anchor"),
    );
    if (donor) {
      const anchorIndex = donor.places.findIndex((place) => place.tier === "anchor");
      const swapIndex = firstFull.places.reduce((best, place, index) => {
        if (place.tier === "anchor") return best;
        if (best < 0) return index;
        return (place.reviewsCount ?? 0) < (firstFull.places[best].reviewsCount ?? 0)
          ? index
          : best;
      }, -1);
      if (anchorIndex >= 0 && swapIndex >= 0) {
        const anchor = donor.places[anchorIndex];
        donor.places[anchorIndex] = firstFull.places[swapIndex];
        firstFull.places[swapIndex] = anchor;
      }
    }
  }

  return next;
}
