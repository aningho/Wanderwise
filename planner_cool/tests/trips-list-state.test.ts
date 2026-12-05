import { describe, expect, it } from "vitest";

import {
  removeTripLocally,
  restoreTripLocally,
  shouldShowAuthSkeleton,
  shouldShowEmptyState,
} from "@/lib/trips/list-state";
import type { SavedTrip } from "@/lib/trips/types";

function trip(id: string): SavedTrip {
  return { id } as SavedTrip;
}

const FIRST = trip("first");
const MIDDLE = trip("middle");
const LAST = trip("last");
const ONLY = trip("only");
const THREE = [FIRST, MIDDLE, LAST];

describe("removeTripLocally", () => {
  it("removes the first trip and keeps the rest in order", () => {
    expect(removeTripLocally(THREE, "first").map((item) => item.id)).toEqual([
      "middle",
      "last",
    ]);
  });

  it("removes a middle trip", () => {
    expect(removeTripLocally(THREE, "middle").map((item) => item.id)).toEqual([
      "first",
      "last",
    ]);
  });

  it("removes the last trip", () => {
    expect(removeTripLocally(THREE, "last").map((item) => item.id)).toEqual([
      "first",
      "middle",
    ]);
  });

  it("removes the only trip", () => {
    expect(removeTripLocally([ONLY], "only")).toEqual([]);
  });

  it("is a no-op for an id that is not in the list", () => {
    expect(removeTripLocally(THREE, "missing")).toHaveLength(3);
  });

  it("does not mutate the original list", () => {
    const original = [...THREE];
    removeTripLocally(original, "middle");
    expect(original).toHaveLength(3);
  });
});

describe("restoreTripLocally (failed delete rollback)", () => {
  it("puts a failed first delete back in its old position", () => {
    const afterDelete = removeTripLocally(THREE, "first");
    const restored = restoreTripLocally(afterDelete, FIRST, 0);
    expect(restored.map((item) => item.id)).toEqual(["first", "middle", "last"]);
  });

  it("puts a failed middle delete back in the middle", () => {
    const afterDelete = removeTripLocally(THREE, "middle");
    const restored = restoreTripLocally(afterDelete, MIDDLE, 1);
    expect(restored.map((item) => item.id)).toEqual(["first", "middle", "last"]);
  });

  it("puts back the only trip", () => {
    expect(restoreTripLocally([], ONLY, 0).map((item) => item.id)).toEqual(["only"]);
  });

  it("does nothing if the background refetch already restored it", () => {
    expect(restoreTripLocally(THREE, MIDDLE, 1)).toBe(THREE);
  });

  it("clamps an out-of-range index instead of throwing", () => {
    const restored = restoreTripLocally([FIRST], LAST, 99);
    expect(restored.map((item) => item.id)).toEqual(["first", "last"]);
  });
});

describe("skeleton and empty-state gates", () => {
  it("shows the auth skeleton only before the first load", () => {
    expect(shouldShowAuthSkeleton(true, false)).toBe(true);
    expect(shouldShowAuthSkeleton(true, true)).toBe(false);
    expect(shouldShowAuthSkeleton(false, false)).toBe(false);
  });

  it("shows the empty state only after loading with no trips", () => {
    expect(shouldShowEmptyState(true, [])).toBe(true);
    expect(shouldShowEmptyState(false, [])).toBe(false);
    expect(shouldShowEmptyState(true, [FIRST])).toBe(false);
  });

  it("never flashes the empty state right after an optimistic delete", () => {
    // The delete removes the only card while `loaded` is already true, so the
    // empty state is correct only once nothing remains — the key is that it
    // never appears while `loaded` is still false.
    const afterDelete = removeTripLocally([ONLY], "only");
    expect(shouldShowEmptyState(true, afterDelete)).toBe(true);
    expect(shouldShowEmptyState(false, afterDelete)).toBe(false);
  });
});
