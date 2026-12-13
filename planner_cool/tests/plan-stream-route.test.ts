import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { generateMockPlan } from "@/lib/mock/plan";
import { tripPlanSchema, type TripPlan } from "@/lib/schemas/plan";
import type { PlanMeta } from "@/lib/plan/generate";

/**
 * The plan route must stream NDJSON, send heartbeats, propagate a client
 * disconnect, and still answer the old single-JSON request.
 */

const generatePlanMock = vi.fn();

vi.mock("@/lib/plan/generate", () => ({
  generatePlan: (...args: unknown[]) => generatePlanMock(...args),
}));

function mockPlan(): TripPlan {
  return tripPlanSchema.parse({
    ...generateMockPlan({ to: "Jaipur", days: 2, people: 2, budget: 20000 }, "Jaipur"),
    id: "stream-plan-1",
    createdAt: new Date().toISOString(),
  });
}

const meta: PlanMeta = {
  degraded: false,
  llmReason: null,
  model: "gemini-3.5-flash-lite",
  cached: false,
  calls: { gemini: 2, tavily: 8, places: 1 },
  cache: { itinerary: false, enrichment: false },
  sections: {
    stay: { status: "ready", source: "live" },
    transport: { status: "ready", source: "live" },
    food: { status: "ready", source: "live" },
  },
  timings: { places: 100, enrichment: 900 },
  timeToFirstSectionMs: 900,
  fallbackReasons: [],
};

function planRequest(stream: boolean): Request {
  return new Request(`http://localhost/api/plan${stream ? "?stream=1" : ""}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(stream ? { Accept: "application/x-ndjson" } : {}),
    },
    body: JSON.stringify({
      request: { to: "Jaipur", days: 2, people: 2, budget: 20000 },
      destination: { name: "Jaipur", region: "Rajasthan", country: "India" },
    }),
  });
}

async function readLine(
  reader: ReadableStreamDefaultReader<Uint8Array>,
): Promise<{ value?: Uint8Array; done: boolean }> {
  return reader.read();
}

beforeEach(() => {
  generatePlanMock.mockReset();
  vi.stubEnv("GEMINI_API_KEY", "test-gemini");
  vi.stubEnv("TAVILY_API_KEY", "test-tavily");
  vi.stubEnv("MOCK_AI", "false");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.resetModules();
});

describe("/api/plan stream", () => {
  it("returns NDJSON, a heartbeat and a final done event", async () => {
    vi.useFakeTimers();
    const gate: { release: (() => void) | null } = { release: null };
    generatePlanMock.mockImplementation(
      async ({ emit }: { emit: (event: unknown) => void }) => {
        emit({ type: "stage", name: "places", status: "started" });
        await new Promise<void>((resolve) => {
          gate.release = resolve;
        });
        const plan = mockPlan();
        emit({ type: "done", plan, meta });
        return { plan, meta };
      },
    );

    const { POST } = await import("@/app/api/plan/route");
    const response = await POST(planRequest(true));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/x-ndjson");

    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    const first = decoder.decode((await readLine(reader)).value);
    expect(first).toContain('"type":"stage"');

    await vi.advanceTimersByTimeAsync(10_000);
    const heartbeat = decoder.decode((await readLine(reader)).value);
    expect(heartbeat).toContain('"type":"heartbeat"');

    gate.release?.();
    await vi.advanceTimersByTimeAsync(0);
    let rest = "";
    while (true) {
      const next = await readLine(reader);
      if (next.done) break;
      rest += decoder.decode(next.value);
    }
    expect(rest).toContain('"type":"done"');
    expect(rest).toContain("stream-plan-1");
  });

  it("returns the same final payload as one JSON body when streaming is off", async () => {
    generatePlanMock.mockResolvedValue({ plan: mockPlan(), meta });

    const { POST } = await import("@/app/api/plan/route");
    const response = await POST(planRequest(false));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.plan.id).toBe("stream-plan-1");
    expect(body.meta.calls.gemini).toBe(2);
  });

  it("aborts the pipeline signal when the client disconnects", async () => {
    const captured: { signal: AbortSignal | null } = { signal: null };
    generatePlanMock.mockImplementation(
      async ({ emit, signal }: { emit: (event: unknown) => void; signal: AbortSignal }) => {
        captured.signal = signal;
        emit({ type: "stage", name: "places", status: "started" });
        await new Promise<void>(() => {
          // Never resolves: the stream is cancelled by the client.
        });
        return { plan: mockPlan(), meta };
      },
    );

    const { POST } = await import("@/app/api/plan/route");
    const response = await POST(planRequest(true));
    const reader = response.body!.getReader();
    await readLine(reader);
    await reader.cancel();

    expect(captured.signal).not.toBeNull();
    expect(captured.signal?.aborted).toBe(true);
  });
});
