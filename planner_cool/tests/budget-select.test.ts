import { describe, expect, it } from "vitest";

import { averageMealPrice, selectBudgetOptions } from "@/lib/budget/select";
import { computeBudget, computationToBudget } from "@/lib/budget/compute";
import { getTripTargets } from "@/lib/ai/trip-targets";
import type { CleanFoodDay, CleanHotel, CleanTransport } from "@/lib/enrichment/sanitize";

const request = {
  to: "Jaipur",
  from: "Mumbai",
  days: 3,
  people: 2,
  budget: 20000,
  budgetMode: "total" as const,
  budgetStyle: "Balanced" as const,
  travelType: "Round Trip" as const,
  travelModes: ["Train" as const],
};

function hotel(
  name: string,
  tier: CleanHotel["tier"],
  pricePerNight: number,
): CleanHotel {
  return {
    tier,
    name,
    stars: null,
    guestRating: null,
    reviewCount: null,
    area: null,
    pricePerNight,
    totalForStay: null,
    priceStatus: "found",
    amenities: [],
    reviewHighlights: [],
    bookingUrl: null,
    sourceName: "example.com",
    sourceUrl: `https://example.com/${name}`,
    checkedAt: null,
  };
}

function transport(
  name: string,
  direction: CleanTransport["direction"],
  fare: number,
): CleanTransport {
  return {
    direction,
    mode: "Train",
    name,
    number: null,
    operator: null,
    busType: null,
    airline: null,
    departure: null,
    arrival: null,
    duration: null,
    runsOn: null,
    fare,
    fares: [],
    bookingUrl: null,
    sourceName: "example.com",
    sourceUrl: `https://example.com/${name}`,
    checkedAt: null,
  };
}

describe("budget-aware option selection", () => {
  it("picks the most comfortable option inside the stay share", () => {
    const hotels = [
      hotel("cheap", "Budget", 900),
      hotel("mid", "Best value", 3500),
      hotel("lux", "Comfort", 9000),
    ];
    const selection = selectBudgetOptions({
      hotels,
      transport: [transport("train", "outbound", 800)],
      request,
      targets: getTripTargets(request),
    });

    // 20,000 * 38% / 2 nights / 1 room = 3,800 per night.
    expect(selection.hotelIndex).toBe(1);
    expect(selection.budgetAdjusted).toBe(false);
  });

  it("moves to the cheapest option and marks the adjustment when nothing fits", () => {
    const hotels = [hotel("mid", "Best value", 5000), hotel("cheap", "Budget", 1200)];
    const selection = selectBudgetOptions({
      hotels,
      transport: [transport("train", "outbound", 800)],
      request: { ...request, budget: 4000 },
      targets: getTripTargets(request),
    });

    expect(selection.hotelIndex).toBe(1);
    expect(selection.budgetAdjusted).toBe(true);
    expect(selection.hotelReason).toMatch(/above the planned stay share/i);
  });

  it("averages only the found meal prices", () => {
    const days = [
      {
        day: 1,
        breakfast: { typicalPrice: 200 },
        lunch: { typicalPrice: 400 },
        dinner: null,
        snacks: null,
      },
    ] as unknown as CleanFoodDay[];
    expect(averageMealPrice(days)).toBe(300);
  });
});

describe("progressive budget", () => {
  it("shows the traveller's number immediately and no fake ₹0", () => {
    const targets = getTripTargets(request);
    const pending = computeBudget({
      request,
      targets,
      pending: ["stay", "transport", "food", "activities", "misc"],
    });

    expect(pending.totalBudget).toBe(20000);
    expect(pending.calculating).toBe(true);
    expect(pending.estimatedTotal).toBe(0);
    for (const line of pending.breakdown) {
      // A pending category is "na", never a number that looks like a real price.
      expect(line.type).toBe("na");
      expect(line.amount).toBe(0);
      expect(line.note).toBe("Calculating…");
    }
  });

  it("compares a per-person budget against the group total", () => {
    const perPerson = { ...request, budget: 10000, budgetMode: "per_person" as const };
    const targets = getTripTargets(perPerson);
    const computation = computeBudget({ request: perPerson, targets });

    expect(computation.targetMode).toBe("per_person");
    expect(computation.totalBudget).toBe(10000);
    // 10,000 per person means the 2 travellers have a 20,000 comparable target.
    expect(computation.overBy).not.toBeNull();
    expect(computation.estimatedTotal).toBeGreaterThan(20000);
    const budget = computationToBudget(computation, "Balanced", 2);
    expect(budget.targetMode).toBe("per_person");
  });

  it("keeps a known category while another is still calculating", () => {
    const targets = getTripTargets(request);
    const partial = computeBudget({
      request,
      targets,
      enrichment: { hotelNightFound: 3000 },
      pending: ["food", "activities", "misc"],
    });

    const stay = partial.breakdown.find((line) => line.category === "stay");
    const food = partial.breakdown.find((line) => line.category === "food");
    expect(stay?.type).toBe("found");
    expect(stay?.amount).toBeGreaterThan(0);
    expect(food?.type).toBe("na");
    expect(partial.calculating).toBe(true);
    expect(partial.estimatedTotal).toBeGreaterThan(0);
  });
});
