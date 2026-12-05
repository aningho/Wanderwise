import type { SavedTrip } from "@/lib/trips/types";

/**
 * Pure list helpers for the My Trips page.
 *
 * They live outside the component so the delete/rollback behaviour can be
 * unit-tested without a browser, and so the React state updates stay pure
 * (no side effects inside a state updater).
 */

/** Remove one trip by id, leaving every other card exactly where it was. */
export function removeTripLocally(trips: SavedTrip[], id: string): SavedTrip[] {
  return trips.filter((trip) => trip.id !== id);
}

/**
 * Put one trip back at its old position after a failed delete. If the trip is
 * somehow already present (a background refetch won), the list is unchanged.
 */
export function restoreTripLocally(
  trips: SavedTrip[],
  trip: SavedTrip,
  index: number,
): SavedTrip[] {
  if (trips.some((item) => item.id === trip.id)) return trips;
  const next = [...trips];
  const safeIndex = Number.isFinite(index)
    ? Math.max(0, Math.min(index, next.length))
    : next.length;
  next.splice(safeIndex, 0, trip);
  return next;
}

/**
 * Should the page show the "checking your session" skeleton? Only before the
 * first successful list load. After that, auth re-checks must not blank the
 * page.
 */
export function shouldShowAuthSkeleton(authLoading: boolean, loaded: boolean): boolean {
  return authLoading && !loaded;
}

/**
 * Should the page show the empty state? Only once we know the list loaded and
 * is genuinely empty. This is what stops the state from flashing after an
 * optimistic delete.
 */
export function shouldShowEmptyState(loaded: boolean, trips: SavedTrip[]): boolean {
  return loaded && trips.length === 0;
}
