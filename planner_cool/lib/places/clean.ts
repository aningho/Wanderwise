import {
  hasEasyAccess,
  isMallType,
  isNightlifeType,
  isNightMarketName,
  suitsSunriseOrSunset,
} from "@/lib/places/categories";
import type { PlacePoolItem } from "@/lib/places/types";

const FILLER_WORDS = new Set(["the", "a", "an", "of", "and", "at", "in", "de", "la", "le"]);
const ALIAS_WORDS = new Set([
  "fort",
  "palace",
  "temple",
  "museum",
  "mahal",
  "qila",
  "garh",
  "gadh",
  "monument",
  "memorial",
  "park",
  "garden",
  "lake",
  "beach",
]);

export function normalizeName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word && !FILLER_WORDS.has(word))
    .filter((word) => !ALIAS_WORDS.has(word))
    .join(" ")
    .trim();
}

export function nameTokens(name: string): Set<string> {
  return new Set(normalizeName(name).split(/\s+/).filter(Boolean));
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size && !b.size) return 1;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 1 : intersection / union;
}

function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let row = 1; row <= a.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= b.length; column += 1) {
      const cost = a[row - 1] === b[column - 1] ? 0 : 1;
      current[column] = Math.min(
        current[column - 1] + 1,
        previous[column] + 1,
        previous[column - 1] + cost,
      );
    }
    previous = current;
  }
  return previous[b.length];
}

export function textSimilarity(a: string, b: string): number {
  if (!a.length || !b.length) return 0;
  const longest = Math.max(a.length, b.length);
  return 1 - editDistance(a, b) / longest;
}

export function fuzzyTokenMatch(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length < 4 || b.length < 4) return false;
  return textSimilarity(a, b) >= 0.75;
}

/** "Place 1" vs "Place 2": the same letters, only the number differs. */
export function differsOnlyByNumber(a: string, b: string): boolean {
  const stripDigits = (value: string) => value.replace(/\d+/g, "#");
  return stripDigits(a) === stripDigits(b) && a !== b;
}

function sharesLongToken(a: string, b: string): boolean {
  const left = a.split(/\s+/).filter((token) => token.length >= 4);
  const right = b.split(/\s+/).filter((token) => token.length >= 4);
  return left.some((token) => right.some((other) => fuzzyTokenMatch(token, other)));
}

function addressPrefix(address: string): string {
  return address
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .join(" ");
}

export function isDuplicateOf(candidate: PlacePoolItem, existing: PlacePoolItem): boolean {
  if (candidate.placeId === existing.placeId) return true;

  const left = normalizeName(candidate.name);
  const right = normalizeName(existing.name);
  if (!left || !right) return false;
  if (left === right) return true;
  if (differsOnlyByNumber(left, right)) return false;
  if (left.includes(right) || right.includes(left)) return true;
  if (jaccard(nameTokens(candidate.name), nameTokens(existing.name)) >= 0.8) return true;
  if (sharesLongToken(left, right) && textSimilarity(left, right) >= 0.8) return true;

  const leftTokens = [...nameTokens(candidate.name)];
  const rightTokens = [...nameTokens(existing.name)];
  if (
    leftTokens.length &&
    rightTokens.length &&
    leftTokens.every((token) => rightTokens.some((other) => fuzzyTokenMatch(token, other))) &&
    leftTokens.some((token) => token.length >= 4)
  ) {
    return true;
  }

  const candidateAddress = addressPrefix(candidate.address);
  const existingAddress = addressPrefix(existing.address);
  if (
    candidateAddress &&
    existingAddress &&
    candidateAddress === existingAddress &&
    (left.includes(right) ||
      right.includes(left) ||
      jaccard(nameTokens(candidate.name), nameTokens(existing.name)) >= 0.5 ||
      (sharesLongToken(left, right) && textSimilarity(left, right) >= 0.6))
  ) {
    return true;
  }

  return false;
}

export type CleanOptions = {
  want: number;
  minRating?: number;
  minReviews?: number;
  kind?: "tourist" | "extras";
};

export type CleanResult = {
  places: PlacePoolItem[];
  droppedClosed: number;
  droppedDuplicate: number;
  usedMinRating: number;
  usedMinReviews: number;
};

function statusAllows(place: PlacePoolItem): boolean {
  const status = place.businessStatus;
  if (!status) return true;
  return status === "OPERATIONAL" || status === "FUTURE_OPENING";
}

function typeAllows(place: PlacePoolItem, kind: "tourist" | "extras"): boolean {
  const types = [place.primaryType, ...place.types].filter(
    (type): type is string => typeof type === "string",
  );
  if (kind === "tourist") {
    if (types.some(isNightlifeType)) return false;
    if (types.some(isMallType)) return false;
    return true;
  }
  return true;
}

export function dedupePlaces(
  incoming: PlacePoolItem[],
  existing: PlacePoolItem[] = [],
): { kept: PlacePoolItem[]; dropped: number } {
  const result = [...existing];
  let dropped = 0;

  for (const candidate of incoming) {
    if (!candidate.placeId || !candidate.name) {
      dropped += 1;
      continue;
    }
    const duplicateIndex = result.findIndex((place) => isDuplicateOf(candidate, place));
    if (duplicateIndex >= 0) {
      if ((candidate.reviewsCount ?? 0) > (result[duplicateIndex].reviewsCount ?? 0)) {
        result[duplicateIndex] = candidate;
      }
      dropped += 1;
      continue;
    }
    result.push(candidate);
  }

  return { kept: result, dropped };
}

function byPopularity(a: PlacePoolItem, b: PlacePoolItem): number {
  const reviews = (b.reviewsCount ?? 0) - (a.reviewsCount ?? 0);
  if (reviews !== 0) return reviews;
  return (b.rating ?? 0) - (a.rating ?? 0);
}

export function rankPlaces(places: PlacePoolItem[]): PlacePoolItem[] {
  return [...places].sort(byPopularity).map((place, index) => ({ ...place, rank: index + 1 }));
}

function thresholdFilter(
  places: PlacePoolItem[],
  minRating: number,
  minReviews: number,
): PlacePoolItem[] {
  return places.filter(
    (place) =>
      (place.rating ?? 0) >= minRating && (place.reviewsCount ?? 0) >= minReviews,
  );
}

export function cleanPlaces(incoming: PlacePoolItem[], options: CleanOptions): CleanResult {
  const kind = options.kind ?? "tourist";
  const minRating = options.minRating ?? 4;
  const minReviews = options.minReviews ?? 20;

  let droppedClosed = 0;
  const open = incoming.filter((place) => {
    if (!place.placeId || !place.name) {
      droppedClosed += 1;
      return false;
    }
    if (!statusAllows(place)) {
      droppedClosed += 1;
      return false;
    }
    if (!typeAllows(place, kind)) {
      droppedClosed += 1;
      return false;
    }
    return true;
  });

  const { kept, dropped } = dedupePlaces(open, []);

  let usedMinRating = minRating;
  let usedMinReviews = minReviews;
  let quality = thresholdFilter(kept, usedMinRating, usedMinReviews);

  if (options.want > 0 && quality.length < options.want) {
    usedMinReviews = Math.min(minReviews, 5);
    quality = thresholdFilter(kept, usedMinRating, usedMinReviews);
  }
  if (options.want > 0 && quality.length < options.want) {
    usedMinRating = Math.min(minRating, 3.6);
    quality = thresholdFilter(kept, usedMinRating, usedMinReviews);
  }

  return {
    places: rankPlaces(quality),
    droppedClosed,
    droppedDuplicate: dropped,
    usedMinRating,
    usedMinReviews,
  };
}

export function mergeIntoPool(pool: PlacePoolItem[], incoming: PlacePoolItem[]): PlacePoolItem[] {
  const { kept } = dedupePlaces(incoming, pool);
  return rankPlaces(kept);
}

export function pickSunriseSunsetPlace(
  pool: PlacePoolItem[],
  usedIds: Set<string>,
  kind: "sunrise" | "sunset",
  easyAccessOnly: boolean,
): PlacePoolItem | null {
  const candidates = pool.filter(
    (place) =>
      !usedIds.has(place.placeId) &&
      suitsSunriseOrSunset({ name: place.name, types: place.types, primaryType: place.primaryType }) &&
      (!easyAccessOnly ||
        hasEasyAccess({ name: place.name, types: place.types, primaryType: place.primaryType })),
  );
  const preferred = candidates.find(
    (place) =>
      kind === "sunrise"
        ? /\b(viewpoint|sunrise|hill|peak|beach|lake|ghat|fort)\b/i.test(place.name)
        : /\b(sunset|viewpoint|lake|beach|promenade|hill|ghat|fort|dam)\b/i.test(place.name),
  );
  return preferred ?? candidates[0] ?? null;
}

export function pickMallOrMarket(
  pool: PlacePoolItem[],
  usedIds: Set<string>,
): PlacePoolItem | null {
  return (
    pool.find(
      (place) =>
        !usedIds.has(place.placeId) &&
        (isNightMarketName(place.name) ||
          [place.primaryType, ...place.types].some(
            (type) => typeof type === "string" && isMallType(type),
          )),
    ) ?? null
  );
}

export function pickNightlife(
  pool: PlacePoolItem[],
  usedIds: Set<string>,
): PlacePoolItem | null {
  return (
    pool.find(
      (place) =>
        !usedIds.has(place.placeId) &&
        [place.primaryType, ...place.types].some(
          (type) => typeof type === "string" && isNightlifeType(type),
        ),
    ) ?? null
  );
}
