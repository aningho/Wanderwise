import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/currency/rates", () => ({
  getRateToInr: vi.fn(async () => ({
    currency: "USD",
    rate: 92.46,
    source: "static",
    asOf: "2026-12-13",
  })),
}));

vi.mock("@/lib/places/build-plan", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/places/build-plan")>();
  return {
    ...actual,
    fetchTouristFirstPage: vi.fn(async () => ({
      pool: [],
      requestsUsed: 0,
      nextPageToken: null,
      failed: true,
    })),
  };
});

vi.mock("@/lib/places/google-client", () => ({
  searchText: vi.fn(async () => ({ places: [], nextPageToken: null, kind: "tourist" })),
}));

vi.mock("@/lib/llm/gateway", () => ({
  callLLM: vi.fn(),
}));

vi.mock("@/lib/routing/day-routing", () => ({
  applyDayRouting: vi.fn(async ({ planned }: { planned: unknown[] }) => ({
    days: planned,
    routing: null,
    optimised: [],
    placements: new Map(),
    matrix: null,
    dropped: [],
    unusedIds: [],
    coordById: new Map(),
    log: {
      n: 0,
      days: planned.length,
      source: "skip",
      matrixMs: 0,
      optMs: 0,
      travelTotal: 0,
    },
  })),
}));

import { fetchTouristFirstPage } from "@/lib/places/build-plan";
import { callLLM } from "@/lib/llm/gateway";
import { generateCircuitPlan } from "@/lib/circuit/plan";
import { countryByIso2 } from "@/lib/geo/countries";
import type { PlanStreamEvent } from "@/lib/plan/generate";
import type { TripRequest } from "@/lib/schemas/tripRequest";

const request: TripRequest = {
  mode: "plan",
  from: "Mumbai",
  to: "Paris",
  stops: [
    { city: "Paris", nights: 4 },
    { city: "Lyon", nights: 2 },
    { city: "Nice", nights: 2 },
  ],
  days: 9,
  people: 2,
  travelType: "Round Trip",
  budgetStyle: "Balanced",
  interests: ["History", "Food"],
  pace: "Balanced",
  allowDifferentArrivalDeparture: true,
  bestOrder: false,
};

beforeEach(() => {
  vi.stubEnv("TRANSITOUS_ENABLED", "false");
  vi.stubEnv("TRANSPORT_DB_PRICES", "false");
  vi.stubEnv("GOOGLE_PLACES_API_KEY", "");
  vi.stubEnv("TAVILY_API_KEY", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("circuit plan", () => {
  it("builds a city-by-city plan with legs, flights and city labels", async () => {
    const events: PlanStreamEvent[] = [];
    const result = await generateCircuitPlan({
      tripRequest: request,
      country: countryByIso2("FR")!,
      emit: (event) => events.push(event),
    });

    expect(result).not.toBeNull();
    const plan = result!.plan;
    expect(plan.circuit?.cities.map((city) => city.name)).toEqual([
      "Paris",
      "Lyon",
      "Nice",
    ]);
    expect(plan.circuit?.cities.reduce((sum, city) => sum + city.nights, 0)).toBe(8);
    expect(plan.days).toHaveLength(9);
    expect(plan.days[0]?.city).toBe("Paris");
    expect(plan.days[4]?.city).toBe("Lyon");
    expect(plan.days[8]?.city).toBe("Nice");
    expect(plan.days[4]?.items.length).toBeGreaterThan(0);
    expect(plan.intercityLegs).toHaveLength(2);
    expect(plan.intercityLegs?.[0]?.options.length).toBeGreaterThan(0);
    expect(plan.homeFlights?.outbound.from).toBe("Mumbai");
    expect(plan.homeFlights?.outbound.to).toBe("Paris");
    expect(plan.homeFlights?.outbound.status).toBe("na");
    expect(plan.homeFlights?.outbound.link).toContain("google.com/travel/flights");
    expect(plan.budget.lines.length).toBeGreaterThan(0);
    expect(plan.budget.lines.some((line) => line.category === "Intercity travel")).toBe(true);
    expect(plan.budget.lines.some((line) => line.category === "Home flights")).toBe(true);
    expect(plan.assumptions.join(" ")).toContain("Transfer days");
    expect(plan.documents.checklist.some((item) => /Passport valid/i.test(item.item))).toBe(true);
    expect(plan.documents.visaNotes).toContain("official embassy");

    const types = events.map((event) => event.type);
    expect(types.indexOf("circuit")).toBeLessThan(types.indexOf("intercity"));
    expect(types.indexOf("intercity")).toBeLessThan(types.indexOf("itinerary"));
    expect(types[types.length - 1]).toBe("done");

    expect(result!.meta.calls.gemini).toBe(0);
    expect(result!.meta.calls.places).toBe(0);
    expect(result!.meta.calls.transitous).toBe(0);
  });

  it("adds a lighter transfer day", async () => {
    const result = await generateCircuitPlan({
      tripRequest: { ...request, discoveryMode: "gems" },
      country: countryByIso2("FR")!,
    });
    const intercity = result!.plan.intercityLegs ?? [];
    expect(intercity.length).toBeGreaterThan(0);
  });

  it("uses one itinerary call for all stops and keeps tiers", async () => {
    vi.stubEnv("GOOGLE_PLACES_API_KEY", "test-key");
    vi.mocked(fetchTouristFirstPage).mockResolvedValue({
      pool: [
        {
          placeId: "popular-1",
          name: "Popular Landmark",
          rank: 1,
          reviewsCount: 50_000,
          rating: 4.7,
          address: "",
          source: "google_places",
          generic: false,
          types: ["museum"],
          primaryType: "museum",
          location: { lat: 48.86, lng: 2.34 },
        },
        {
          placeId: "gem-1",
          name: "Quiet Small Museum",
          rank: 20,
          reviewsCount: 100,
          rating: 4.8,
          address: "",
          source: "google_places",
          generic: false,
          types: ["museum"],
          primaryType: "museum",
          location: { lat: 48.87, lng: 2.35 },
        },
      ],
      requestsUsed: 1,
      nextPageToken: null,
      failed: false,
    });
    vi.mocked(callLLM).mockResolvedValue({
      data: {
        destination: { summary: "A three-city route.", whyChosen: "You asked for it." },
        days: [],
        interestNotes: [],
      },
      modelUsed: "test",
      fromCache: false,
      degraded: false,
      degradedReason: null,
      usage: { inputTokens: 0, outputTokens: 0 },
    } as never);

    const result = await generateCircuitPlan({
      tripRequest: { ...request, discoveryMode: "balanced" },
      country: countryByIso2("FR")!,
    });

    expect(result!.plan.degraded).toBe(false);
    expect(result!.meta.calls.gemini).toBe(1);
    expect(result!.meta.calls.places).toBeGreaterThanOrEqual(3);
    expect(result!.meta.calls.places).toBeLessThanOrEqual(8);
    expect(callLLM).toHaveBeenCalledOnce();
    expect(fetchTouristFirstPage).toHaveBeenCalledTimes(3);
    const tiers = result!.plan.days.flatMap((day) =>
      day.items.map((item) => item.tier).filter(Boolean),
    );
    expect(tiers.length).toBeGreaterThan(0);
  });
});
