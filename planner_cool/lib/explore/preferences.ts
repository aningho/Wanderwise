import type { ExploreScope } from "@/lib/explore/types";

export const EXPLORE_FROM_KEY = "wanderwise:exploreFrom";
export const EXPLORE_SCOPE_KEY = "wanderwise:exploreScope";

export function readExploreFrom(): string {
  try {
    return window.localStorage.getItem(EXPLORE_FROM_KEY) ?? "";
  } catch {
    return "";
  }
}

export function writeExploreFrom(value: string): void {
  try {
    if (value.trim()) window.localStorage.setItem(EXPLORE_FROM_KEY, value);
    else window.localStorage.removeItem(EXPLORE_FROM_KEY);
  } catch {
    return;
  }
}

export function asExploreScope(value: string): ExploreScope {
  return value === "india" || value === "abroad" ? value : "mix";
}

export function readExploreScope(): ExploreScope {
  try {
    return asExploreScope(window.sessionStorage.getItem(EXPLORE_SCOPE_KEY) ?? "mix");
  } catch {
    return "mix";
  }
}

export function writeExploreScope(scope: ExploreScope): void {
  try {
    window.sessionStorage.setItem(EXPLORE_SCOPE_KEY, scope);
  } catch {
    return;
  }
}
