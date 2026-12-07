import {
  hasEasyAccess,
  isMallType,
  isNightlifeType,
  isNightMarketName,
} from "@/lib/places/categories";
import { pickMallOrMarket, pickNightlife, pickSunriseSunsetPlace } from "@/lib/places/clean";
import type { ExtraKind, PlacePoolItem, ResolvedExtra } from "@/lib/places/types";

export const GENERIC_EXTRA_TEXT: Record<ExtraKind, string> = {
  sunrise: "Sunrise at a good viewpoint nearby",
  sunset: "Sunset at a good viewpoint nearby",
  mall: "Evening at a popular local mall or market (ask your hotel for the nearest)",
  market: "Browse a local market in the old town (ask your stay for the nearest)",
  night_market: "Evening at a local night market (ask your stay for the nearest)",
  nightlife: "A popular bar street near the city centre (ask your hotel for the safest option)",
  family_night: "Family-friendly evening: night market, light show or cultural show nearby",
};

export const NIGHTLIFE_ID_NOTE = "Entry needs ID. Legal drinking age differs by state.";

export type ExtrasDayInput = { day: number; extras: { kind: ExtraKind; reason: string }[] };

export type ExtrasResolution = {
  resolved: Map<number, ResolvedExtra[]>;
  usedIds: Set<string>;
  missingKinds: ExtraKind[];
};

function genericExtra(kind: ExtraKind, reason: string): ResolvedExtra {
  return {
    kind,
    reason,
    name: GENERIC_EXTRA_TEXT[kind],
    place: null,
    generic: true,
  };
}

function realExtra(kind: ExtraKind, reason: string, place: PlacePoolItem): ResolvedExtra {
  return {
    kind,
    reason,
    name: place.name,
    place: {
      placeId: place.placeId,
      name: place.name,
      rank: place.rank,
      reviewsCount: place.reviewsCount,
      rating: place.rating,
      address: place.address,
      source: "google_places",
      generic: false,
    },
    generic: false,
    location: place.location,
  };
}

export function resolveExtras(input: {
  days: ExtrasDayInput[];
  pool: PlacePoolItem[];
  easyAccessOnly: boolean;
  nightlifeAllowed: boolean;
  allowExtraRequest: boolean;
}): ExtrasResolution {
  const resolved = new Map<number, ResolvedExtra[]>();
  const usedIds = new Set<string>();
  const missingKinds = new Set<ExtraKind>();

  function take(
    kind: ExtraKind,
    reason: string,
    finder: () => PlacePoolItem | null,
    needsRealName = true,
  ): ResolvedExtra {
    const place = finder();
    if (!place) {
      if (needsRealName) missingKinds.add(kind);
      return genericExtra(kind, reason);
    }
    usedIds.add(place.placeId);
    return realExtra(kind, reason, place);
  }

  for (const day of input.days) {
    const list: ResolvedExtra[] = [];
    for (const extra of day.extras) {
      if (extra.kind === "sunrise" || extra.kind === "sunset") {
        const sunKind: "sunrise" | "sunset" = extra.kind;
        list.push(
          take(
            extra.kind,
            extra.reason,
            () => pickSunriseSunsetPlace(input.pool, usedIds, sunKind, input.easyAccessOnly),
            false,
          ),
        );
        continue;
      }

      if (extra.kind === "nightlife") {
        if (!input.nightlifeAllowed) {
          list.push(genericExtra("family_night", "Family-friendly evening instead of nightlife"));
          continue;
        }
        list.push(
          take(extra.kind, extra.reason, () => pickNightlife(input.pool, usedIds)),
        );
        continue;
      }

      if (extra.kind === "mall" || extra.kind === "market") {
        list.push(
          take(extra.kind, extra.reason, () => pickMallOrMarket(input.pool, usedIds)),
        );
        continue;
      }

      if (extra.kind === "family_night" || extra.kind === "night_market") {
        list.push(genericExtra(extra.kind, extra.reason));
        missingKinds.add(extra.kind);
        continue;
      }
    }
    resolved.set(day.day, list);
  }

  return {
    resolved,
    usedIds,
    missingKinds: input.allowExtraRequest ? [...missingKinds] : [],
  };
}

export function extrasQueryFor(
  destination: string,
  kinds: ExtraKind[],
  nightlifeAllowed: boolean,
): string | null {
  if (kinds.includes("nightlife") && nightlifeAllowed) {
    return `popular bars and pubs in ${destination}`;
  }
  if (kinds.includes("mall") || kinds.includes("market")) {
    return `famous shopping malls and night markets in ${destination}`;
  }
  if (kinds.includes("family_night") || kinds.includes("night_market")) {
    return `popular evening attractions and night markets in ${destination}`;
  }
  return null;
}

export function classifyExtraResult(place: PlacePoolItem): ExtraKind {
  const types = [place.primaryType, ...place.types].filter(
    (type): type is string => typeof type === "string",
  );
  if (types.some(isNightlifeType)) return "nightlife";
  if (types.some(isMallType)) return "mall";
  if (isNightMarketName(place.name)) return "night_market";
  return "family_night";
}

function matchesExtraKind(place: PlacePoolItem, kind: ExtraKind): boolean {
  if (kind === "nightlife") return classifyExtraResult(place) === "nightlife";
  if (kind === "mall" || kind === "market") {
    const types = [place.primaryType, ...place.types].filter(
      (type): type is string => typeof type === "string",
    );
    return types.some(isMallType) || isNightMarketName(place.name);
  }
  if (kind === "night_market") return isNightMarketName(place.name);
  return classifyExtraResult(place) === "family_night";
}

export function fillExtrasFromResults(
  resolution: ExtrasResolution,
  results: PlacePoolItem[],
  kinds: ExtraKind[],
): ExtrasResolution {
  const used = new Set(resolution.usedIds);
  const resolved = new Map(resolution.resolved);

  for (const [day, extras] of resolved.entries()) {
    resolved.set(
      day,
      extras.map((extra) => {
        if (!extra.generic || !kinds.includes(extra.kind)) return extra;
        const match = results.find(
          (place) => !used.has(place.placeId) && matchesExtraKind(place, extra.kind),
        );
        if (!match) return extra;
        used.add(match.placeId);
        return realExtra(extra.kind, extra.reason, match);
      }),
    );
  }

  return { resolved, usedIds: used, missingKinds: [] };
}

export function removeForbiddenNightlife(
  extras: ResolvedExtra[],
  ageRule: "kids" | "seniors" | "adults",
): ResolvedExtra[] {
  if (ageRule === "adults") return extras;
  return extras.map((extra) =>
    extra.kind === "nightlife"
      ? genericExtra("family_night", "Family-friendly evening instead of nightlife")
      : extra,
  );
}

export function isEasyAccessPlace(place: PlacePoolItem): boolean {
  return hasEasyAccess({ name: place.name, types: place.types, primaryType: place.primaryType });
}

export function extraTipFor(extra: ResolvedExtra): string {
  if (extra.kind === "nightlife") return NIGHTLIFE_ID_NOTE;
  if (extra.kind === "sunrise") {
    return "Optional. Sunrise is early, so plan a late breakfast and a lighter morning after it.";
  }
  if (extra.kind === "sunset") {
    return "Arrive 30 to 45 minutes before the real sunset time and keep the return trip short.";
  }
  if (extra.generic) {
    return "A general suggestion, not a confirmed business. Ask your stay for the nearest safe option.";
  }
  return extra.reason;
}
