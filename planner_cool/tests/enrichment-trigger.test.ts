import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CombinedEnrichmentResponse } from "@/lib/client/enrichment";

/**
 * Part 3.8: opening more than one section quickly must still produce exactly one
 * request, and a loaded section must not refire.
 */

vi.mock("@/lib/client/enrichment", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/client/enrichment")>();
  return { ...actual, runAllEnrichment: vi.fn() };
});

beforeEach(async () => {
  const { clearSharedEnrichment } = await import("@/lib/client/enrichment-shared");
  clearSharedEnrichment();
});

function answer(tag: string): CombinedEnrichmentResponse {
  return {
    hotels: { status: "ready", options: [], checkedAt: "2026-12-09", note: null, estimated: false },
    transport: { status: "ready", options: [], checkedAt: "2026-12-09", note: null, estimated: false },
    food: { status: "ready", mustTry: [], days: [], checkedAt: "2026-12-09", note: null, estimated: false },
    fallback: false,
    degraded: false,
    sources: [],
    checkedAt: "2026-12-09",
    telemetry: { sections: [tag], tavilyCalls: 1, geminiCalls: 1, cacheHit: false, issues: [] },
  };
}

const input = {
  destination: "Udaipur",
  days: 3,
  people: 2,
  budget: 20000,
  budgetMode: "total" as const,
  travelModes: ["Train"],
  pace: "Balanced",
};

describe("3.8 one request for all sections", () => {
  it("coalesces concurrent sections into a single loader call", async () => {
    const loader = vi.fn(async () => answer("hotels"));
    const { sharedEnrichment } = await import("@/lib/client/enrichment-shared");

    // Three sections mount at once, which is the tab-switch / strict-mode case.
    const [a, b, c] = await Promise.all([
      sharedEnrichment(input, loader),
      sharedEnrichment(input, loader),
      sharedEnrichment(input, loader),
    ]);

    expect(loader).toHaveBeenCalledTimes(1);
    expect(a).toEqual(b);
    expect(b).toEqual(c);
  });

  it("does not fire again for the same inputs after the answer arrived", async () => {
    const loader = vi.fn(async () => answer("hotels"));
    const { sharedEnrichment } = await import("@/lib/client/enrichment-shared");

    await sharedEnrichment(input, loader);
    await sharedEnrichment(input, loader);

    expect(loader).toHaveBeenCalledTimes(1);
  });

  it("fires once per distinct request", async () => {
    const loader = vi.fn(async () => answer("hotels"));
    const { sharedEnrichment } = await import("@/lib/client/enrichment-shared");

    await sharedEnrichment(input, loader);
    await sharedEnrichment({ ...input, destination: "Jaipur" }, loader);

    expect(loader).toHaveBeenCalledTimes(2);
  });
});
