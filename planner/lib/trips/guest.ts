import type { TripPlan } from "@/lib/schemas/plan";
import type { TripRequest } from "@/lib/schemas/tripRequest";
import { titleForPlan } from "@/lib/utils";
import { migrateLegacyStorage } from "@/lib/storageMigration";
import { TripsError, type SavedTrip, type SaveTripInput } from "@/lib/trips/types";

const TRIPS_KEY = "wanderwise:trips";
const CHECKLIST_PREFIX = "wanderwise:checklist:";

type GuestTripRecord = {
  id: string;
  title: string;
  plan: TripPlan;
  request: TripRequest;
  createdAt: string;
  updatedAt: string;
  mock?: boolean;
};

function storageAvailable(): boolean {
  if (typeof window === "undefined" || !window.localStorage) return false;
  migrateLegacyStorage();
  return true;
}

function readTrips(): GuestTripRecord[] {
  if (!storageAvailable()) return [];
  try {
    const raw = window.localStorage.getItem(TRIPS_KEY);
    const parsed = raw ? (JSON.parse(raw) as GuestTripRecord[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeTrips(trips: GuestTripRecord[]): void {
  if (!storageAvailable()) return;
  try {
    window.localStorage.setItem(TRIPS_KEY, JSON.stringify(trips.slice(0, 50)));
  } catch {
    // Quota exceeded or private browsing.
  }
}

function readChecklist(id: string): Record<string, boolean> {
  if (!storageAvailable()) return {};
  try {
    const raw = window.localStorage.getItem(`${CHECKLIST_PREFIX}${id}`);
    const parsed = raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeChecklist(id: string, checklist: Record<string, boolean>): void {
  if (!storageAvailable()) return;
  try {
    window.localStorage.setItem(`${CHECKLIST_PREFIX}${id}`, JSON.stringify(checklist));
  } catch {
    // Ignore storage failures.
  }
}

function withChecklist(record: GuestTripRecord): SavedTrip {
  return {
    ...record,
    checklist: readChecklist(record.id),
    source: "local",
  };
}

export function listGuestTrips(): SavedTrip[] {
  return readTrips()
    .map(withChecklist)
    .sort((a, b) => (b.updatedAt > a.updatedAt ? 1 : -1));
}

export function getGuestTrip(id: string): SavedTrip | null {
  const record = readTrips().find((trip) => trip.id === id);
  return record ? withChecklist(record) : null;
}

export function saveGuestTrip(input: SaveTripInput): SavedTrip {
  const bytes = new TextEncoder().encode(JSON.stringify(input.plan)).length;
  if (bytes > 1_000_000) {
    throw new TripsError("This plan is too large to save (over 1 MB).");
  }

  const now = new Date().toISOString();
  const existing = readTrips().find((trip) => trip.id === input.plan.id);
  const checklist =
    input.checklist ?? (existing ? readChecklist(existing.id) : {}) ?? {};

  const record: GuestTripRecord = {
    id: input.plan.id,
    title:
      input.title?.trim() ||
      existing?.title ||
      titleForPlan(input.plan.destination.name, input.plan.facts.days),
    plan: input.plan,
    request: input.request,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    mock: input.mock ?? existing?.mock,
  };

  writeTrips([record, ...readTrips().filter((trip) => trip.id !== record.id)]);
  if (input.checklist) writeChecklist(record.id, checklist);

  return { ...record, checklist, source: "local" };
}

export function updateGuestTripPlan(id: string, plan: TripPlan): SavedTrip | null {
  const trips = readTrips();
  const index = trips.findIndex((trip) => trip.id === id);
  if (index === -1) return null;

  const updated: GuestTripRecord = {
    ...trips[index],
    plan,
    updatedAt: new Date().toISOString(),
  };
  trips[index] = updated;
  writeTrips(trips);
  return withChecklist(updated);
}

export function renameGuestTrip(id: string, title: string): SavedTrip | null {
  const clean = title.trim().slice(0, 100);
  if (!clean) return null;

  const trips = readTrips();
  const index = trips.findIndex((trip) => trip.id === id);
  if (index === -1) return null;

  const updated = { ...trips[index], title: clean, updatedAt: new Date().toISOString() };
  trips[index] = updated;
  writeTrips(trips);
  return withChecklist(updated);
}

export function updateGuestChecklist(
  id: string,
  checklist: Record<string, boolean>,
): SavedTrip | null {
  const record = readTrips().find((trip) => trip.id === id);
  if (!record) return null;

  writeChecklist(id, checklist);
  const updated = { ...record, updatedAt: new Date().toISOString() };
  const trips = readTrips().map((trip) => (trip.id === id ? updated : trip));
  writeTrips(trips);
  return { ...updated, checklist, source: "local" };
}

export function duplicateGuestTrip(id: string): SavedTrip | null {
  const source = getGuestTrip(id);
  if (!source) return null;

  const newId = crypto.randomUUID();
  const now = new Date().toISOString();
  return saveGuestTrip({
    plan: { ...source.plan, id: newId, createdAt: now },
    request: source.request,
    checklist: source.checklist,
    title: `${source.title} (copy)`.slice(0, 100),
    mock: source.mock,
  });
}

export function removeGuestTrip(id: string): void {
  writeTrips(readTrips().filter((trip) => trip.id !== id));
  if (storageAvailable()) {
    window.localStorage.removeItem(`${CHECKLIST_PREFIX}${id}`);
  }
}

export function deleteGuestTrip(id: string): void {
  removeGuestTrip(id);
}

export function guestTripCount(): number {
  return readTrips().length;
}
