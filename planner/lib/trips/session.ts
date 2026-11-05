import type { TripPlan } from "@/lib/schemas/plan";
import { titleForPlan } from "@/lib/utils";
import { TripsError, type SavedTrip, type SaveTripInput } from "@/lib/trips/types";

const SESSION_KEY = "wanderwise:session-trips";

function available(): boolean {
  return typeof window !== "undefined" && Boolean(window.sessionStorage);
}

function read(): SavedTrip[] {
  if (!available()) return [];
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    const parsed = raw ? (JSON.parse(raw) as SavedTrip[]) : [];
    return Array.isArray(parsed) ? parsed.map((trip) => ({ ...trip, source: "session" })) : [];
  } catch {
    return [];
  }
}

function write(trips: SavedTrip[]): void {
  if (!available()) return;
  try {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(trips.slice(0, 10)));
  } catch {
    // Session storage can be unavailable; the plan still renders in memory.
  }
}

function sizeGuard(plan: TripPlan): void {
  const bytes = new TextEncoder().encode(JSON.stringify(plan)).length;
  if (bytes > 1_000_000) {
    throw new TripsError("This plan is too large to keep in this tab (over 1 MB).");
  }
}

export function listSessionTrips(): SavedTrip[] {
  return read().sort((a, b) => (b.updatedAt > a.updatedAt ? 1 : -1));
}

export function getSessionTrip(id: string): SavedTrip | null {
  return read().find((trip) => trip.id === id) ?? null;
}

export function saveSessionTrip(input: SaveTripInput): SavedTrip {
  sizeGuard(input.plan);
  const now = new Date().toISOString();
  const existing = getSessionTrip(input.plan.id);
  const trip: SavedTrip = {
    id: input.plan.id,
    title:
      input.title?.trim() ||
      existing?.title ||
      titleForPlan(input.plan.destination.name, input.plan.facts.days),
    plan: input.plan,
    request: input.request,
    checklist: input.checklist ?? existing?.checklist ?? {},
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    mock: input.mock ?? existing?.mock,
    source: "session",
  };
  write([trip, ...read().filter((item) => item.id !== trip.id)]);
  return trip;
}

export function updateSessionTripPlan(id: string, plan: TripPlan): SavedTrip | null {
  const trips = read();
  const index = trips.findIndex((trip) => trip.id === id);
  if (index === -1) return null;
  const updated = { ...trips[index], plan, updatedAt: new Date().toISOString() };
  trips[index] = updated;
  write(trips);
  return updated;
}

export function updateSessionChecklist(
  id: string,
  checklist: Record<string, boolean>,
): SavedTrip | null {
  const trips = read();
  const index = trips.findIndex((trip) => trip.id === id);
  if (index === -1) return null;
  const updated = {
    ...trips[index],
    checklist,
    updatedAt: new Date().toISOString(),
  };
  trips[index] = updated;
  write(trips);
  return updated;
}

export function renameSessionTrip(id: string, title: string): SavedTrip | null {
  const clean = title.trim().slice(0, 100);
  if (!clean) return null;
  const trips = read();
  const index = trips.findIndex((trip) => trip.id === id);
  if (index === -1) return null;
  const updated = { ...trips[index], title: clean, updatedAt: new Date().toISOString() };
  trips[index] = updated;
  write(trips);
  return updated;
}

export function deleteSessionTrip(id: string): void {
  write(read().filter((trip) => trip.id !== id));
}

export function removeSessionTrip(id: string): void {
  deleteSessionTrip(id);
}

export function duplicateSessionTrip(id: string): SavedTrip | null {
  const source = getSessionTrip(id);
  if (!source) return null;
  const newId = crypto.randomUUID();
  const now = new Date().toISOString();
  return saveSessionTrip({
    plan: { ...source.plan, id: newId, createdAt: now },
    request: source.request,
    checklist: { ...source.checklist },
    title: `${source.title} (copy)`.slice(0, 100),
    mock: source.mock,
  });
}
