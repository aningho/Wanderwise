import type { TripPlan } from "@/lib/schemas/plan";
import type { TripRequest } from "@/lib/schemas/tripRequest";
import { titleForPlan } from "@/lib/utils";
import { TripsError, type SavedTrip, type SaveTripInput } from "@/lib/trips/types";
import { migrateLegacyStorage } from "@/lib/storageMigration";

// Browser bundles run this before any component effect reads storage.
migrateLegacyStorage();

/**
 * New guest plans live in sessionStorage for the current tab only.
 * The localStorage keys are legacy: they are read only so old trips can be
 * imported into an account. New guest trips are never written there.
 */
const SESSION_TRIPS_KEY = "wanderwise:session-trips";
const SESSION_CHECKLIST_PREFIX = "wanderwise:session-checklist:";
const LEGACY_TRIPS_KEY = "wanderwise:trips";
const LEGACY_CHECKLIST_PREFIX = "wanderwise:checklist:";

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
  return typeof window !== "undefined" && Boolean(window.sessionStorage);
}

function writeRecords(records: GuestTripRecord[]): void {
  if (!storageAvailable()) return;
  try {
    window.sessionStorage.setItem(SESSION_TRIPS_KEY, JSON.stringify(records.slice(0, 50)));
  } catch {
    // Quota exceeded or private browsing.
  }
}

function readChecklist(id: string): Record<string, boolean> {
  if (typeof window === "undefined") return {};
  try {
    const raw =
      window.sessionStorage.getItem(`${SESSION_CHECKLIST_PREFIX}${id}`) ??
      window.localStorage.getItem(`${LEGACY_CHECKLIST_PREFIX}${id}`);
    const parsed = raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeChecklist(id: string, checklist: Record<string, boolean>): void {
  if (!storageAvailable()) return;
  try {
    window.sessionStorage.setItem(`${SESSION_CHECKLIST_PREFIX}${id}`, JSON.stringify(checklist));
  } catch {
    // Ignore storage failures.
  }
}

function readSessionTrips(): GuestTripRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(SESSION_TRIPS_KEY);
    const parsed = raw ? (JSON.parse(raw) as GuestTripRecord[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeSessionTrips(trips: GuestTripRecord[]): void {
  writeRecords(trips);
}

function readLegacyTrips(): GuestTripRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LEGACY_TRIPS_KEY);
    const parsed = raw ? (JSON.parse(raw) as GuestTripRecord[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function withChecklist(record: GuestTripRecord): SavedTrip {
  return {
    ...record,
    checklist: readChecklist(record.id),
    source: "local",
  };
}

/** Legacy local trips, used only by the import dialog. */
export function listGuestTrips(): SavedTrip[] {
  return readLegacyTrips()
    .map(withChecklist)
    .sort((a, b) => (b.updatedAt > a.updatedAt ? 1 : -1));
}

export function getGuestTrip(id: string): SavedTrip | null {
  const sessionRecord = readSessionTrips().find((trip) => trip.id === id);
  if (sessionRecord) return withChecklist(sessionRecord);

  const legacyRecord = readLegacyTrips().find((trip) => trip.id === id);
  return legacyRecord ? withChecklist(legacyRecord) : null;
}

export function saveGuestTrip(input: SaveTripInput): SavedTrip {
  const bytes = new TextEncoder().encode(JSON.stringify(input.plan)).length;
  if (bytes > 1_000_000) {
    throw new TripsError("This plan is too large to save (over 1 MB).");
  }

  const now = new Date().toISOString();
  const existing =
    readSessionTrips().find((trip) => trip.id === input.plan.id) ??
    readLegacyTrips().find((trip) => trip.id === input.plan.id);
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

  writeSessionTrips([
    record,
    ...readSessionTrips().filter((trip) => trip.id !== record.id),
  ]);
  if (input.checklist) writeChecklist(record.id, checklist);

  return { ...record, checklist, source: "local" };
}

export function updateGuestTripPlan(id: string, plan: TripPlan): SavedTrip | null {
  const trips = readSessionTrips();
  const index = trips.findIndex((trip) => trip.id === id);

  if (index === -1) {
    const legacy = readLegacyTrips().find((trip) => trip.id === id);
    if (!legacy) return null;
    return saveGuestTrip({ plan, request: legacy.request, mock: legacy.mock });
  }

  const updated: GuestTripRecord = {
    ...trips[index],
    plan,
    updatedAt: new Date().toISOString(),
  };
  trips[index] = updated;
  writeSessionTrips(trips);
  return withChecklist(updated);
}

export function renameGuestTrip(id: string, title: string): SavedTrip | null {
  const clean = title.trim().slice(0, 100);
  if (!clean) return null;

  const trips = readSessionTrips();
  const index = trips.findIndex((trip) => trip.id === id);
  if (index === -1) return null;

  const updated = { ...trips[index], title: clean, updatedAt: new Date().toISOString() };
  trips[index] = updated;
  writeSessionTrips(trips);
  return withChecklist(updated);
}

export function updateGuestChecklist(
  id: string,
  checklist: Record<string, boolean>,
): SavedTrip | null {
  const record = readSessionTrips().find((trip) => trip.id === id);
  if (!record) return null;

  writeChecklist(id, checklist);
  const updated = { ...record, updatedAt: new Date().toISOString() };
  const trips = readSessionTrips().map((trip) => (trip.id === id ? updated : trip));
  writeSessionTrips(trips);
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
  if (typeof window === "undefined") return;
  writeSessionTrips(readSessionTrips().filter((trip) => trip.id !== id));

  try {
    window.localStorage.setItem(
      LEGACY_TRIPS_KEY,
      JSON.stringify(readLegacyTrips().filter((trip) => trip.id !== id)),
    );
    window.sessionStorage.removeItem(`${SESSION_CHECKLIST_PREFIX}${id}`);
    window.localStorage.removeItem(`${LEGACY_CHECKLIST_PREFIX}${id}`);
  } catch {
    // Ignore storage failures.
  }
}

export function deleteGuestTrip(id: string): void {
  removeGuestTrip(id);
}

/** Count of old device-only trips still available for import. */
export function guestTripCount(): number {
  return readLegacyTrips().length;
}
