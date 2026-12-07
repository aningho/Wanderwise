import type { RoutingConfig } from "@/lib/routing/config";
import { haversineKm, medianPoint } from "@/lib/routing/geo";
import { interestScoreFor } from "@/lib/routing/interests";
import type { LatLng, RoutingPlace } from "@/lib/routing/types";

export type SelectablePlace = {
  placeId: string;
  name: string;
  reviewsCount: number | null;
  rating: number | null;
  types: string[];
  primaryType: string | null;
  businessStatus?: string | null;
  location?: LatLng;
  pin?: "first" | "last";
  lockedDay?: number;
  extraKind?: string;
  visitMinutes?: number;
  opensAt?: number | null;
  closesAt?: number | null;
};

export type ScoredPlace = SelectablePlace & {
  score: number;
  popularity: number;
  interest: number;
  ratingBonus: number;
  primaryTypeKey: string;
};

export type SelectionResult = {
  selected: ScoredPlace[];
  backups: ScoredPlace[];
  droppedOutliers: string[];
  droppedByTypeCap: string[];
};

const TYPE_SHARE = 0.4;

function isClosed(place: SelectablePlace): boolean {
  const status = place.businessStatus;
  if (!status) return false;
  return status !== "OPERATIONAL" && status !== "FUTURE_OPENING";
}

export function popularityFor(reviewsCount: number | null, maxReviews: number): number {
  const reviews = Math.max(0, reviewsCount ?? 0);
  if (maxReviews <= 0) return 0;
  return Math.log(1 + reviews) / Math.log(1 + maxReviews);
}

export function ratingBonusFor(rating: number | null): number {
  const value = rating ?? 0;
  return Math.min(1, Math.max(0, (value - 4) / 1));
}

export function scorePlace(
  place: SelectablePlace,
  input: { maxReviews: number; interests: string[] },
): Omit<ScoredPlace, keyof SelectablePlace> & { score: number } {
  const popularity = popularityFor(place.reviewsCount, input.maxReviews);
  const interest = interestScoreFor(
    { name: place.name, types: place.types, primaryType: place.primaryType },
    input.interests,
  );
  const ratingBonus = ratingBonusFor(place.rating);
  return {
    popularity,
    interest,
    ratingBonus,
    score: 0.6 * popularity + 0.3 * interest + 0.1 * ratingBonus,
    primaryTypeKey: (place.primaryType ?? place.types[0] ?? "unknown").toLowerCase(),
  };
}

export function selectPlaces(input: {
  places: SelectablePlace[];
  want: number;
  interests: string[];
  config: RoutingConfig;
}): SelectionResult {
  const usable = input.places.filter((place) => place.location && !isClosed(place));
  if (!usable.length) {
    return { selected: [], backups: [], droppedOutliers: [], droppedByTypeCap: [] };
  }

  const maxReviews = Math.max(...usable.map((place) => place.reviewsCount ?? 0));
  const scored: ScoredPlace[] = usable
    .map((place) => ({ ...place, ...scorePlace(place, { maxReviews, interests: input.interests }) }))
    .sort((a, b) => b.score - a.score);

  const byPopularity = [...usable].sort(
    (a, b) => (b.reviewsCount ?? 0) - (a.reviewsCount ?? 0),
  );
  const mustSee = byPopularity.find((place) => !isClosed(place)) ?? null;
  const topThree = new Set(byPopularity.slice(0, 3).map((place) => place.placeId));

  const centre = medianPoint(
    usable.map((place) => place.location as LatLng),
  );
  const droppedOutliers: string[] = [];
  const withinRadius = scored.filter((place) => {
    if (!centre) return true;
    const distance = haversineKm(centre, place.location as LatLng);
    if (distance <= input.config.maxRadiusKm) return true;
    if (topThree.has(place.placeId) || place.pin) return true;
    droppedOutliers.push(place.placeId);
    return false;
  });

  const cap = Math.max(0, input.config.maxStops);
  const target = Math.max(0, Math.min(cap, Math.round(input.want)));
  const limit = target > 0 ? target : cap;
  const typeLimit = Math.max(1, Math.floor(limit * TYPE_SHARE));
  const selected: ScoredPlace[] = [];
  const droppedByTypeCap: string[] = [];
  const chosenIds = new Set<string>();

  function pick(place: ScoredPlace, enforceTypeCap: boolean) {
    if (selected.length >= limit || chosenIds.has(place.placeId)) return;
    if (enforceTypeCap) {
      const sameType = selected.filter(
        (candidate) => candidate.primaryTypeKey === place.primaryTypeKey,
      ).length;
      if (sameType >= typeLimit) {
        droppedByTypeCap.push(place.placeId);
        return;
      }
    }
    selected.push(place);
    chosenIds.add(place.placeId);
  }

  if (mustSee) {
    const scoredMustSee = withinRadius.find((place) => place.placeId === mustSee.placeId);
    if (scoredMustSee) pick(scoredMustSee, false);
  }

  const pinned = withinRadius.filter((place) => place.pin);
  for (const place of pinned) pick(place, false);

  for (const place of withinRadius) {
    if (selected.length >= limit) break;
    pick(place, true);
  }

  if (selected.length < limit) {
    for (const place of withinRadius) {
      if (selected.length >= limit) break;
      pick(place, false);
    }
  }

  const backups = scored.filter((place) => !chosenIds.has(place.placeId));
  return { selected, backups, droppedOutliers, droppedByTypeCap };
}

export function toRoutingPlace(place: SelectablePlace, score: number, visitMinutes: number): RoutingPlace {
  return {
    id: place.placeId,
    name: place.name,
    lat: (place.location as LatLng).lat,
    lng: (place.location as LatLng).lng,
    score,
    visitMinutes,
    pin: place.pin,
    lockedDay: place.lockedDay,
    opensAt: place.opensAt ?? null,
    closesAt: place.closesAt ?? null,
    extraKind: place.extraKind,
  };
}
