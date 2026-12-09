import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * End-to-end guard for the outage: drive the REAL /api/enrich/all handler with
 * mocked Tavily and a mocked gateway, then assert the JSON the UI receives.
 *
 * The previous version of this test suite passed while the product was broken,
 * because the gateway's JSON-Schema conversion threw before the request and no
 * test ever looked at the wire shape.
 */

vi.mock("@/lib/search/tavily", () => ({
  searchTavily: vi.fn(async (queries: string[]) => {
    const query = queries.join(" ");
    if (/hotel/i.test(query)) {
      return {
        queries,
        results: [
          {
            title: "Example Hotel",
            url: "https://www.makemytrip.com/hotels/example-hotel",
            content: "Rooms from ₹3,200 per night. 3 star hotel, rating 4.1.",
          },
        ],
        sources: [{ title: "Example Hotel", url: "https://www.makemytrip.com/hotels/example-hotel" }],
        searchedAt: new Date().toISOString(),
      };
    }
    if (/train|bus|flight/i.test(query)) {
      return {
        queries,
        results: [
          {
            title: "Mumbai to Jaipur trains",
            url: "https://www.ixigo.com/trains",
            content: "12985 express fare ₹850 sleeper.",
          },
        ],
        sources: [{ title: "Trains", url: "https://www.ixigo.com/trains" }],
        searchedAt: new Date().toISOString(),
      };
    }
    return {
      queries,
      results: [
        {
          title: "Jaipur food",
          url: "https://example.com/food",
          content: "Dal baati is a local dish.",
        },
      ],
      sources: [{ title: "Food", url: "https://example.com/food" }],
      searchedAt: new Date().toISOString(),
    };
  }),
  extractTavily: vi.fn(async () => []),
  isTavilyConfigured: () => true,
}));

const callLLM = vi.fn();

vi.mock("@/lib/llm/gateway", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/llm/gateway")>();
  return { ...actual, callLLM: (...args: unknown[]) => callLLM(...args) };
});

function request(body: Record<string, unknown> = {}) {
  return new Request("http://localhost/api/enrich/all", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      destination: "Jaipur",
      from: "Mumbai",
      days: 2,
      people: 2,
      budget: 20000,
      budgetMode: "total",
      travelType: "Round Trip",
      travelModes: ["Train"],
      pace: "Balanced",
      foodNames: ["Rawat Mishthan Bhandar"],
      ...body,
    }),
  });
}

beforeEach(() => {
  callLLM.mockReset();
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.stubEnv("TAVILY_API_KEY", "test-tavily");
  vi.stubEnv("MOCK_AI", "false");
});

describe("/api/enrich/all wire shape", () => {
  it("returns a per-section status the UI can render", async () => {
    callLLM.mockResolvedValue({
      data: {
        hotels: {
          options: [
            {
              tier: "Budget",
              name: "Example Hotel",
              stars: 3,
              guestRating: 4.1,
              reviewCount: 100,
              area: "Old city",
              pricePerNight: 3200,
              totalForStay: null,
              priceStatus: "Found", // wrong casing on purpose
              amenities: [],
              reviewHighlights: [],
              bookingUrl: null,
              sourceName: "makemytrip.com",
              sourceUrl: "https://www.makemytrip.com/hotels/example-hotel",
              checkedAt: null,
            },
          ],
        },
        transport: {
          options: [
            {
              direction: "outbound",
              mode: "train", // wrong casing on purpose
              name: "Jaipur Express",
              fare: 850,
            },
          ],
        },
        food: { mustTry: ["Dal baati"], days: [{ day: 1 }] },
      },
      modelUsed: "gemini-3.5-flash-lite",
      fromCache: false,
      degraded: false,
      degradedReason: null,
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const { POST } = await import("@/app/api/enrich/all/route");
    const response = await POST(request());
    expect(response.status).toBe(200);
    const body = await response.json();

    // Every section carries a status, its data and a date.
    expect(body.hotels.status).toBe("ready");
    expect(body.transport.status).toBe("ready");
    expect(body.food.status).toBe("ready");
    expect(body.hotels.options).toHaveLength(1);
    expect(body.transport.options).toHaveLength(1);
    expect(body.food.mustTry).toEqual(["Dal baati"]);
    expect(body.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(body.fallback).toBe(false);
    expect(body.telemetry.geminiCalls).toBe(1);

    // Normalisation happened, so the UI's enums always match.
    expect(body.hotels.options[0].priceStatus).toBe("found");
    expect(body.transport.options[0].mode).toBe("Train");
  });

  it("keeps a good section when another one is empty", async () => {
    callLLM.mockResolvedValue({
      data: {
        hotels: { options: [] },
        transport: {
          options: [{ direction: "outbound", mode: "Train", name: "Jaipur Express", fare: 850 }],
        },
        food: { mustTry: [], days: [] },
      },
      modelUsed: "gemini-3.5-flash-lite",
      fromCache: false,
      degraded: false,
      degradedReason: null,
      usage: { inputTokens: 10, outputTokens: 10 },
    });

    const { POST } = await import("@/app/api/enrich/all/route");
    const body = await (await POST(request())).json();

    expect(body.transport.status).toBe("ready");
    // Hotels fall back to the Tavily-extracted price, never to nothing.
    expect(body.hotels.status).not.toBe("failed");
  });

  it("returns 200 with estimates instead of an empty object when degraded", async () => {
    callLLM.mockResolvedValue({
      data: null,
      modelUsed: null,
      fromCache: false,
      degraded: true,
      degradedReason: "no_capacity",
      usage: { inputTokens: 0, outputTokens: 0 },
    });

    const { POST } = await import("@/app/api/enrich/all/route");
    const response = await POST(request());
    expect(response.status).toBe(200);
    const body = await response.json();

    expect(body.fallback).toBe(true);
    // Transport always has a labelled estimate, and food reuses a real name.
    expect(body.transport.status).toBe("degraded");
    expect(body.transport.options.length).toBeGreaterThan(0);
    expect(body.food.days[0]?.lunch?.name).toBe("Rawat Mishthan Bhandar");
  });
});
