import { titleForPlan } from "@/lib/utils";
import type { DiscoverResult, TripPlan } from "@/lib/schemas/plan";
import type { TripRequest } from "@/lib/schemas/tripRequest";

export type SavedTrip = {
  id: string;
  title: string;
  plan: TripPlan;
  request: TripRequest;
  createdAt: string;
  updatedAt: string;
  mock?: boolean;
};

const TRIPS_KEY = "tripwise:trips";
const DISCOVERY_KEY = "tripwise:discovery";
const CHECKLIST_PREFIX = "tripwise:checklist:";
const SURPRISE_EXCLUDES_KEY = "tripwise:surprise-excluded";

function storageAvailable(): boolean {
  return typeof window !== "undefined" && Boolean(window.localStorage);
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

export function listTrips(): SavedTrip[] {
  const trips = readJson<SavedTrip[]>(TRIPS_KEY, []);
  return Array.isArray(trips)
    ? [...trips].sort((a, b) => (b.updatedAt > a.updatedAt ? 1 : -1))
    : [];
}

export function getTrip(id: string): SavedTrip | null {
  return listTrips().find((trip) => trip.id === id) ?? null;
}

export function saveNewTrip(plan: TripPlan, request: TripRequest, mock = false): SavedTrip {
  const now = new Date().toISOString();
  const existing = getTrip(plan.id);
  const trip: SavedTrip = {
    id: plan.id,
    title: titleForPlan(plan.destination.name, plan.facts.days),
    plan,
    request,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    mock,
  };
  const others = listTrips().filter((item) => item.id !== plan.id);
  writeJson(TRIPS_KEY, [trip, ...others].slice(0, 50));
  return trip;
}

export function updateTripPlan(id: string, plan: TripPlan): SavedTrip | null {
  const trips = listTrips();
  const index = trips.findIndex((trip) => trip.id === id);
  if (index === -1) return null;
  const updated: SavedTrip = {
    ...trips[index],
    plan,
    updatedAt: new Date().toISOString(),
  };
  trips[index] = updated;
  writeJson(TRIPS_KEY, trips);
  return updated;
}

export function renameTrip(id: string, title: string): SavedTrip | null {
  const trips = listTrips();
  const index = trips.findIndex((trip) => trip.id === id);
  if (index === -1) return null;
  const clean = title.trim().slice(0, 100);
  if (!clean) return null;
  const updated = { ...trips[index], title: clean, updatedAt: new Date().toISOString() };
  trips[index] = updated;
  writeJson(TRIPS_KEY, trips);
  return updated;
}

export function duplicateTrip(id: string): SavedTrip | null {
  const source = getTrip(id);
  if (!source) return null;
  const now = new Date().toISOString();
  const newId = crypto.randomUUID();
  const copy: SavedTrip = {
    ...source,
    id: newId,
    title: `${source.title} (copy)`.slice(0, 100),
    plan: { ...source.plan, id: newId, createdAt: now },
    createdAt: now,
    updatedAt: now,
  };
  writeJson(TRIPS_KEY, [copy, ...listTrips()].slice(0, 50));
  return copy;
}

export function deleteTrip(id: string): void {
  writeJson(TRIPS_KEY, listTrips().filter((trip) => trip.id !== id));
  if (storageAvailable()) {
    window.localStorage.removeItem(`${CHECKLIST_PREFIX}${id}`);
  }
}

export type DiscoveryHandoff = {
  request: TripRequest;
  result: DiscoverResult;
};

export function saveDiscoveryHandoff(handoff: DiscoveryHandoff): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(DISCOVERY_KEY, JSON.stringify(handoff));
  } catch {
    // Session storage can be unavailable; the page will show an empty state.
  }
}

export function readDiscoveryHandoff(): DiscoveryHandoff | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(DISCOVERY_KEY);
    return raw ? (JSON.parse(raw) as DiscoveryHandoff) : null;
  } catch {
    return null;
  }
}

export function loadChecklist(id: string): Record<string, boolean> {
  return readJson<Record<string, boolean>>(`${CHECKLIST_PREFIX}${id}`, {});
}

export function saveChecklist(id: string, values: Record<string, boolean>): void {
  writeJson(`${CHECKLIST_PREFIX}${id}`, values);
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
  const value = window.localStorage.getItem("tripwise:advanced");
  return value === null ? null : value === "true";
}

export function writeStoredAdvanced(value: boolean): void {
  if (!storageAvailable()) return;
  window.localStorage.setItem("tripwise:advanced", String(value));
}
