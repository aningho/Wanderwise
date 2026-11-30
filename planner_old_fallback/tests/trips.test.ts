import { beforeEach, describe, expect, it, vi } from "vitest";

const cloudState = vi.hoisted(() => ({ context: null as unknown }));

vi.mock("@/lib/trips/cloud", () => ({
  getCloudContext: vi.fn(async () => cloudState.context),
  listCloudTrips: vi.fn(async () => []),
  getCloudTrip: vi.fn(async () => null),
  saveCloudTrip: vi.fn(async (_context, input) => ({
    id: input.plan.id,
    title: "Cloud trip",
    plan: input.plan,
    request: input.request,
    checklist: input.checklist ?? {},
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    source: "cloud",
  })),
  renameCloudTrip: vi.fn(async () => null),
  deleteCloudTrip: vi.fn(async () => true),
  updateCloudTripPlan: vi.fn(async () => null),
  updateCloudChecklist: vi.fn(async () => null),
  duplicateCloudTrip: vi.fn(async () => null),
}));

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    clear: () => map.clear(),
  };
}

const plan = {
  id: "trip-1",
  destination: { name: "Yercaud" },
  facts: { days: 3 },
} as never;

const request = { from: "Chennai" } as never;

async function loadTrips() {
  vi.resetModules();
  return import("@/lib/trips");
}

let local: Storage;
let session: Storage;

beforeEach(() => {
  local = memoryStorage();
  session = memoryStorage();
  vi.stubGlobal("window", { localStorage: local, sessionStorage: session });
  vi.stubGlobal("localStorage", local);
  vi.stubGlobal("sessionStorage", session);
  cloudState.context = null;
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
});

describe("guest and cloud trip switching", () => {
  it("stores a new guest plan in sessionStorage, not localStorage", async () => {
    const { saveTrip, getTrip } = await loadTrips();

    const saved = await saveTrip({ plan, request });
    expect(saved.source).toBe("local");

    expect(session.getItem("wanderwise:session-trips")).toContain("trip-1");
    expect(local.getItem("wanderwise:trips")).toBeNull();
    expect((await getTrip("trip-1"))?.source).toBe("local");
  });

  it("uses the cloud store when a user session exists", async () => {
    cloudState.context = { supabase: {}, user: { id: "user-1" } };
    const { saveTrip, getTrip } = await loadTrips();

    const saved = await saveTrip({ plan, request });
    expect(saved.source).toBe("cloud");

    const cloud = await import("@/lib/trips/cloud");
    expect(cloud.saveCloudTrip).toHaveBeenCalledTimes(1);
    expect(await getTrip("trip-1")).toBeNull();
    expect(cloud.getCloudTrip).toHaveBeenCalledWith(cloudState.context, "trip-1");
  });

  it("migrates old tripwise keys on first client import", async () => {
    local.setItem("tripwise:advanced", "false");
    local.setItem("tripwise:trips", JSON.stringify([{ id: "old-trip" }]));

    await loadTrips();

    expect(local.getItem("wanderwise:advanced")).toBe("false");
    expect(local.getItem("wanderwise:trips")).toContain("old-trip");
    expect(local.getItem("tripwise:advanced")).toBeNull();
    expect(local.getItem("tripwise:trips")).toBeNull();
  });
});
