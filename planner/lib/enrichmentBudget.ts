import { recalculateBudget, roundMoney } from "@/lib/budget";
import type { Hotel } from "@/lib/schemas/enrichment";
import type { Budget, TripPlan } from "@/lib/schemas/plan";

export type TransportBudgetChoice = {
  label: string;
  fare: number;
  priceStatus: "found" | "estimate" | "na";
  direction: "outbound" | "return";
};

function matches(category: string, words: string[]): boolean {
  const value = category.toLowerCase();
  return words.some((word) => value.includes(word));
}

function updateLine(
  budget: Budget,
  words: string[],
  fallbackCategory: string,
  perPerson: number,
  groupTotal: number,
  found: boolean,
): Budget {
  const lines = budget.lines.map((line) =>
    matches(line.category, words)
      ? {
          ...line,
          perPerson: {
            ...line.perPerson,
            amount: roundMoney(perPerson),
            kind: found ? ("verified" as const) : ("estimate" as const),
          },
          groupTotal: {
            ...line.groupTotal,
            amount: roundMoney(groupTotal),
            kind: found ? ("verified" as const) : ("estimate" as const),
          },
        }
      : line,
  );

  if (!lines.some((line) => matches(line.category, words))) {
    lines.push({
      category: fallbackCategory,
      perPerson: {
        amount: roundMoney(perPerson),
        currency: "INR",
        kind: found ? "verified" : "estimate",
      },
      groupTotal: {
        amount: roundMoney(groupTotal),
        currency: "INR",
        kind: found ? "verified" : "estimate",
      },
    });
  }

  return recalculateBudget({ ...budget, lines });
}

export function applyHotelChoice(plan: TripPlan, hotel: Hotel): TripPlan {
  if (hotel.priceStatus === "na" || hotel.pricePerNight === null) return plan;
  const travellers = Math.max(1, plan.facts.travellers);
  const nights = Math.max(1, plan.facts.days - 1);
  const groupTotal = hotel.totalForStay ?? hotel.pricePerNight * nights;
  const perPerson = groupTotal / travellers;
  return {
    ...plan,
    budget: updateLine(
      plan.budget,
      ["accommodation", "stay", "hotel"],
      "Accommodation (live)",
      perPerson,
      groupTotal,
      hotel.priceStatus === "found",
    ),
  };
}

export function applyTransportChoice(
  plan: TripPlan,
  choice: TransportBudgetChoice,
): TripPlan {
  if (choice.priceStatus === "na" || !Number.isFinite(choice.fare)) return plan;
  const travellers = Math.max(1, plan.facts.travellers);
  const roundTripFactor = plan.facts.tripType.toLowerCase().includes("round") ? 2 : 1;
  const perPerson = choice.fare * roundTripFactor;
  const groupTotal = perPerson * travellers;
  return {
    ...plan,
    budget: updateLine(
      plan.budget,
      ["transport", "travel", "train", "bus", "flight"],
      "Transport (live)",
      perPerson,
      groupTotal,
      choice.priceStatus === "found",
    ),
  };
}

export function applyFoodChoice(plan: TripPlan, groupEstimate: number): TripPlan {
  if (!Number.isFinite(groupEstimate) || groupEstimate <= 0) return plan;
  const travellers = Math.max(1, plan.facts.travellers);
  return {
    ...plan,
    budget: updateLine(
      plan.budget,
      ["food", "meal", "dining"],
      "Food (live estimate)",
      groupEstimate / travellers,
      groupEstimate,
      false,
    ),
  };
}
