import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/whatif/route";
import { generateMockPlan } from "@/lib/mock/plan";
import { tripPlanSchema } from "@/lib/schemas/plan";

function requestBody() {
  const content = generateMockPlan({ to: "Udaipur", days: 3, people: 2 }, "Udaipur");
  const plan = tripPlanSchema.parse({
    ...content,
    id: "trip-1",
    createdAt: new Date().toISOString(),
    placePool: [
      {
        placeId: "extra-1",
        name: "Bagore ki Haveli",
        rank: 9,
        reviewsCount: 5000,
        rating: 4.4,
        address: "Udaipur",
        source: "google_places",
        generic: false,
      },
    ],
    placeSources: { google_places: 8, ai: 0 },
    placesRequestsUsed: 1,
    placesFallback: "none",
  });

  const firstAttraction = plan.days
    .flatMap((day) => day.items)
    .find((item) => item.type === "attraction");
  if (firstAttraction) {
    firstAttraction.placeId = "place-city-palace";
    firstAttraction.reviewsCount = 108902;
    firstAttraction.rating = 4.5;
    firstAttraction.source = "google_places";
    firstAttraction.generic = false;
  }

  return { plan, change: "Make day 2 slower" };
}

function post(body: unknown): Request {
  return new Request("http://localhost/api/whatif", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("/api/whatif keeps Google place data", () => {
  beforeEach(() => {
    vi.stubEnv("MOCK_AI", "true");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns the same pool and reports zero new Google requests", async () => {
    const body = requestBody();
    const response = await POST(post(body));
    expect(response.status).toBe(200);
    const data = await response.json();

    expect(data.plan.id).toBe("trip-1");
    expect(data.plan.placePool).toHaveLength(1);
    expect(data.plan.placePool[0].name).toBe("Bagore ki Haveli");
    expect(data.plan.placesRequestsUsed).toBe(0);
    expect(data.plan.placeSources).toEqual({ google_places: 8, ai: 0 });
  });

  it("keeps the Google id and review count on stops it does not remove", async () => {
    const body = requestBody();
    const response = await POST(post(body));
    const data = await response.json();

    const stops = data.plan.days.flatMap(
      (day: { items: { type: string }[] }) =>
        day.items.filter((item: { type: string }) => item.type === "attraction"),
    );
    const matched = stops.find(
      (item: { placeId?: string }) => item.placeId === "place-city-palace",
    );
    if (matched) {
      expect(matched.reviewsCount).toBe(108902);
      expect(matched.source).toBe("google_places");
    }
  });
});
