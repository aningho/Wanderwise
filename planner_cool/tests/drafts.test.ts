import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/trips/cloud", () => ({
  getCloudContext: vi.fn(),
}));

import { getCloudContext } from "@/lib/trips/cloud";
import {
  PENDING_DRAFT_KEY,
  deleteDraft,
  flushPendingDraft,
  listDrafts,
  queueDraft,
  saveDraft,
  updateDraft,
} from "@/lib/drafts";

const row = {
  id: "draft-1",
  preset_id: "france",
  title: "France · 9 days",
  config: {
    days: 9,
    travellers: 2,
    style: "balanced",
    stops: [
      { city: "Paris", nights: 4 },
      { city: "Lyon", nights: 2 },
      { city: "Nice", nights: 2 },
    ],
  },
  created_at: "2026-12-13T10:00:00.000Z",
  updated_at: "2026-12-13T10:00:00.000Z",
};

type Chain = Record<string, ReturnType<typeof vi.fn>>;

function chainWith(terminal: string, result: unknown): Chain {
  const chain: Chain = {};
  for (const method of ["insert", "update", "delete", "select", "eq", "order"]) {
    chain[method] = vi.fn(() => chain);
  }
  chain[terminal] = vi.fn(async () => result);
  return chain;
}

function contextFor(chain: Chain) {
  return {
    supabase: { from: vi.fn(() => chain) },
    user: { id: "user-1" },
  } as never;
}

const session = new Map<string, string>();
const sessionStorageMock = {
  getItem: (key: string) => session.get(key) ?? null,
  setItem: (key: string, value: string) => {
    session.set(key, value);
  },
  removeItem: (key: string) => {
    session.delete(key);
  },
};

beforeEach(() => {
  session.clear();
  vi.stubGlobal("window", { sessionStorage: sessionStorageMock });
  vi.mocked(getCloudContext).mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("package drafts", () => {
  it("returns no drafts for a guest", async () => {
    vi.mocked(getCloudContext).mockResolvedValue(null);
    await expect(listDrafts()).resolves.toEqual([]);
  });

  it("refuses to save for a guest and queues the config instead", async () => {
    vi.mocked(getCloudContext).mockResolvedValue(null);
    await expect(
      saveDraft({
        presetId: "france",
        title: "France · 9 days",
        config: row.config as never,
      }),
    ).rejects.toThrow("Sign in to save this idea.");

    queueDraft({
      presetId: "france",
      title: "France · 9 days",
      config: row.config as never,
    });
    expect(session.get(PENDING_DRAFT_KEY)).toContain("france");
    await expect(flushPendingDraft()).resolves.toBeNull();
    expect(session.has(PENDING_DRAFT_KEY)).toBe(true);
  });

  it("lists saved drafts for a signed-in user", async () => {
    const chain = chainWith("order", { data: [row], error: null });
    vi.mocked(getCloudContext).mockResolvedValue(contextFor(chain));

    const drafts = await listDrafts();
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({
      id: "draft-1",
      presetId: "france",
      source: "cloud",
    });
    expect(drafts[0]?.config.days).toBe(9);
  });

  it("saves and flushes a pending draft after sign-in", async () => {
    const chain = chainWith("single", { data: row, error: null });
    vi.mocked(getCloudContext).mockResolvedValue(contextFor(chain));

    queueDraft({
      presetId: "france",
      title: "France · 9 days",
      config: row.config as never,
    });

    const saved = await flushPendingDraft();
    expect(saved?.id).toBe("draft-1");
    expect(session.has(PENDING_DRAFT_KEY)).toBe(false);
    expect(chain.insert).toHaveBeenCalledOnce();
  });

  it("updates and deletes a draft", async () => {
    const updateChain = chainWith("maybeSingle", { data: row, error: null });
    vi.mocked(getCloudContext).mockResolvedValue(contextFor(updateChain));
    const updated = await updateDraft("draft-1", { title: "New title" });
    expect(updated?.id).toBe("draft-1");
    expect(updateChain.update).toHaveBeenCalledWith(
      expect.objectContaining({ title: "New title" }),
    );

    const deleteChain = chainWith("maybeSingle", { data: { id: "draft-1" }, error: null });
    vi.mocked(getCloudContext).mockResolvedValue(contextFor(deleteChain));
    await expect(deleteDraft("draft-1")).resolves.toBe(true);
    expect(deleteChain.delete).toHaveBeenCalledOnce();
  });

  it("rejects writes for a guest", async () => {
    vi.mocked(getCloudContext).mockResolvedValue(null);
    await expect(updateDraft("draft-1", { title: "x" })).rejects.toThrow("Sign in");
    await expect(deleteDraft("draft-1")).rejects.toThrow("Sign in");
  });
});
