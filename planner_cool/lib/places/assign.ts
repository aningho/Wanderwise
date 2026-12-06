import type { PlacePoolItem } from "@/lib/places/types";

export function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const radius = 6371;
  const toRadians = (value: number) => (value * Math.PI) / 180;
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * radius * Math.asin(Math.min(1, Math.sqrt(h)));
}

function distanceBetween(a: PlacePoolItem, b: PlacePoolItem): number | null {
  if (!a.location || !b.location) return null;
  return haversineKm(a.location, b.location);
}

export type AssignDayQuota = {
  day: number;
  touristPlaces: number;
};

export type AssignInput = {
  pool: PlacePoolItem[];
  quotas: AssignDayQuota[];
};

export type AssignResult = {
  days: { day: number; places: PlacePoolItem[] }[];
  used: PlacePoolItem[];
  backups: PlacePoolItem[];
};

export function assignPlacesToDays(input: AssignInput): AssignResult {
  const ranked = [...input.pool].sort((a, b) => {
    const aRank = a.rank ?? Number.MAX_SAFE_INTEGER;
    const bRank = b.rank ?? Number.MAX_SAFE_INTEGER;
    return aRank - bRank;
  });

  const totalQuota = input.quotas.reduce((sum, quota) => sum + Math.max(0, quota.touristPlaces), 0);
  const candidates = ranked.slice(0, Math.max(0, totalQuota));
  const remaining = [...candidates];
  const days: AssignResult["days"] = [];
  const used: PlacePoolItem[] = [];

  const allocation = allocateAcrossDays(
    input.quotas.map((quota) => Math.max(0, quota.touristPlaces)),
    candidates.length,
  );

  for (let index = 0; index < input.quotas.length; index += 1) {
    const quota = input.quotas[index];
    const wanted = allocation[index];
    const chosen: PlacePoolItem[] = [];
    if (wanted > 0 && remaining.length > 0) {
      const seed = remaining.shift() as PlacePoolItem;
      chosen.push(seed);

      while (chosen.length < wanted && remaining.length > 0) {
        const nearestIndex = findNearestIndex(remaining, chosen);
        const [next] = remaining.splice(nearestIndex, 1);
        chosen.push(next);
      }
    }
    used.push(...chosen);
    days.push({ day: quota.day, places: chosen });
  }

  const usedIds = new Set(used.map((place) => place.placeId));
  const backups = ranked
    .filter((place) => !usedIds.has(place.placeId))
    .sort((a, b) => (a.rank ?? Number.MAX_SAFE_INTEGER) - (b.rank ?? Number.MAX_SAFE_INTEGER));

  return { days, used, backups };
}

/**
 * Split the available places across the days.
 *
 * When there are enough places, every day gets exactly its quota. When the pool
 * is short, an early day must not eat the whole pool: each day that wants a place
 * gets one first, then the rest go to the days with the most room. Without this,
 * a short pool left the last days with food only and no sightseeing at all.
 */
export function allocateAcrossDays(quotas: number[], available: number): number[] {
  const allocation = quotas.map(() => 0);
  let budget = Math.max(0, Math.min(available, quotas.reduce((sum, quota) => sum + quota, 0)));

  for (let index = 0; index < quotas.length && budget > 0; index += 1) {
    if (quotas[index] > 0) {
      allocation[index] = 1;
      budget -= 1;
    }
  }

  while (budget > 0) {
    let target = -1;
    let mostRoom = 0;
    for (let index = 0; index < quotas.length; index += 1) {
      const room = quotas[index] - allocation[index];
      if (room > mostRoom) {
        mostRoom = room;
        target = index;
      }
    }
    if (target < 0) break;
    allocation[target] += 1;
    budget -= 1;
  }

  return allocation;
}

function findNearestIndex(remaining: PlacePoolItem[], chosen: PlacePoolItem[]): number {
  const located = chosen.filter((place) => place.location);
  if (!located.length) return 0;

  let bestIndex = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let index = 0; index < remaining.length; index += 1) {
    const candidate = remaining[index];
    const distance = located
      .map((place) => distanceBetween(place, candidate))
      .filter((value): value is number => value !== null)
      .sort((a, b) => a - b)[0];
    const comparable = distance ?? Number.POSITIVE_INFINITY;
    const candidateRank = candidate.rank ?? Number.MAX_SAFE_INTEGER;
    const bestPlace = remaining[bestIndex];
    const bestRank = bestPlace?.rank ?? Number.MAX_SAFE_INTEGER;
    if (
      comparable < bestDistance ||
      (comparable === bestDistance && candidateRank < bestRank)
    ) {
      bestDistance = comparable;
      bestIndex = index;
    }
  }
  return bestIndex;
}
