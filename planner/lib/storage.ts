import type { DiscoverResult } from "@/lib/schemas/plan";
import type { TripRequest } from "@/lib/schemas/tripRequest";
import { migrateLegacyStorage } from "@/lib/storageMigration";

const DISCOVERY_KEY = "wanderwise:discovery";
const SURPRISE_EXCLUDES_KEY = "wanderwise:surprise-excluded";

function storageAvailable(): boolean {
  if (typeof window === "undefined" || !window.localStorage) return false;
  migrateLegacyStorage();
  return true;
}

function readJson<T>(key: string, fallback: T): T {
  if (!storageAvailable()) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  if (!storageAvailable()) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Quota exceeded or private browsing: fail quietly rather than breaking the page.
  }
}

export type DiscoveryHandoff = {
  request: TripRequest;
  result: DiscoverResult;
};

export function saveDiscoveryHandoff(handoff: DiscoveryHandoff): void {
  if (typeof window === "undefined") return;
  migrateLegacyStorage();
  try {
    window.sessionStorage.setItem(DISCOVERY_KEY, JSON.stringify(handoff));
  } catch {
    // Session storage can be unavailable; the page will show an empty state.
  }
}

export function readDiscoveryHandoff(): DiscoveryHandoff | null {
  if (typeof window === "undefined") return null;
  migrateLegacyStorage();
  try {
    const raw = window.sessionStorage.getItem(DISCOVERY_KEY);
    return raw ? (JSON.parse(raw) as DiscoveryHandoff) : null;
  } catch {
    return null;
  }
}

export function readSurpriseExcludes(): string[] {
  const names = readJson<string[]>(SURPRISE_EXCLUDES_KEY, []);
  return Array.isArray(names)
    ? names.filter((name) => typeof name === "string").slice(-10)
    : [];
}

export function writeSurpriseExcludes(names: string[]): void {
  writeJson(SURPRISE_EXCLUDES_KEY, names.slice(-10));
}

export function clearSurpriseExcludes(): void {
  if (storageAvailable()) window.localStorage.removeItem(SURPRISE_EXCLUDES_KEY);
}

export function readStoredAdvanced(): boolean | null {
  if (!storageAvailable()) return null;
  const value = window.localStorage.getItem("wanderwise:advanced");
  return value === null ? null : value === "true";
}

export function writeStoredAdvanced(value: boolean): void {
  if (!storageAvailable()) return;
  window.localStorage.setItem("wanderwise:advanced", String(value));
}
