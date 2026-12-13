import type { ExploreScope } from "@/lib/explore/types";

export function normalizeExploreQuery(query: string): string {
  return query
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
}

export function exploreCacheHint(
  query: string,
  scope: ExploreScope,
  homeCountry: string,
): string {
  return `explore:v1:${normalizeExploreQuery(query)}:${scope}:${homeCountry.trim().toUpperCase()}`;
}
