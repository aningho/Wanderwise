import type { TripRequest } from "@/lib/schemas/tripRequest";
import type { TripTargets } from "@/lib/ai/trip-targets";
import type { CleanFoodDay, CleanHotel, CleanTransport } from "@/lib/enrichment/sanitize";

/**
 * How a trip's budget is meant to be split. These are planning shares, not
 * prices: they decide which already-fetched option is recommended, and the
 * deterministic budget uses the same picks. Override only through code, so the
 * plan and the budget can never disagree about the split.
 */
export const BUDGET_SHARE = {
  stay: 0.38,
  transport: 0.25,
  food: 0.22,
} as const;

export type OptionSelection = {
  hotelIndex: number | null;
  outboundIndex: number | null;
  returnIndex: number | null;
  /** True when the pick moved down a tier to fit the budget. */
  budgetAdjusted: boolean;
  hotelReason: string | null;
  transportReason: string | null;
};

function nightsFor(days: number): number {
  return Math.max(1, days - 1);
}

function roomsFor(people: number): number {
  return Math.max(1, Math.ceil(people / 2));
}

function usablePrice(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

function comparableBudget(request: TripRequest, people: number): number | null {
  if (!request.budget || request.budget <= 0) return null;
  return request.budgetMode === "per_person" ? request.budget * people : request.budget;
}

function cheapestIndex(options: CleanHotel[]): number | null {
  let best: number | null = null;
  let bestPrice = Number.POSITIVE_INFINITY;
  options.forEach((option, index) => {
    const price = usablePrice(option.pricePerNight);
    if (price !== null && price < bestPrice) {
      best = index;
      bestPrice = price;
    }
  });
  return best;
}

/**
 * Pick the best option that still fits its share of the user's budget.
 *
 * With no budget, or no usable prices, the first named option wins (the model
 * labels its own order). This is deterministic and costs no call.
 */
export function selectBudgetOptions(input: {
  hotels: CleanHotel[];
  transport: CleanTransport[];
  request: TripRequest;
  targets: TripTargets;
}): OptionSelection {
  const people = Math.max(1, input.request.people ?? 1);
  const nights = nightsFor(input.targets.days);
  const rooms = roomsFor(people);
  const total = comparableBudget(input.request, people);

  const hotels = input.hotels;
  let hotelIndex = hotels.length ? 0 : null;
  let budgetAdjusted = false;
  let hotelReason: string | null = null;

  if (hotels.length) {
    if (total === null) {
      const bestValue = hotels.findIndex((hotel) => /best value/i.test(hotel.tier));
      hotelIndex = bestValue >= 0 ? bestValue : 0;
    } else {
      const perNightShare = (total * BUDGET_SHARE.stay) / nights / rooms;
      const affordable = hotels
        .map((hotel, index) => ({ index, price: usablePrice(hotel.pricePerNight) }))
        .filter(
          (entry): entry is { index: number; price: number } =>
            entry.price !== null && entry.price <= perNightShare,
        )
        .sort((a, b) => b.price - a.price);

      if (affordable.length) {
        // The most comfortable option that still fits the stay share.
        hotelIndex = affordable[0].index;
      } else {
        hotelIndex = cheapestIndex(hotels) ?? 0;
        budgetAdjusted = true;
        hotelReason = "Chosen because live hotel prices are above the planned stay share.";
      }
    }
  }

  const outbound = input.transport
    .map((option, index) => ({ option, index }))
    .filter((entry) => entry.option.direction === "outbound");
  const returns = input.transport
    .map((option, index) => ({ option, index }))
    .filter((entry) => entry.option.direction === "return");
  const legs = input.request.travelType === "One Way" ? 1 : 2;

  function pickTransport(
    group: { option: CleanTransport; index: number }[],
  ): { index: number | null; adjusted: boolean } {
    if (!group.length) return { index: null, adjusted: false };
    if (total === null) return { index: group[0].index, adjusted: false };

    const perLegShare = (total * BUDGET_SHARE.transport) / people / legs;
    const affordable = group
      .filter((entry) => {
        const fare = usablePrice(entry.option.fare);
        return fare !== null && fare <= perLegShare;
      })
      .sort(
        (a, b) =>
          (usablePrice(a.option.fare) ?? Number.POSITIVE_INFINITY) -
          (usablePrice(b.option.fare) ?? Number.POSITIVE_INFINITY),
      );
    if (affordable.length) return { index: affordable[0].index, adjusted: false };

    const cheapest = [...group].sort(
      (a, b) =>
        (usablePrice(a.option.fare) ?? Number.POSITIVE_INFINITY) -
        (usablePrice(b.option.fare) ?? Number.POSITIVE_INFINITY),
    )[0];
    return { index: cheapest?.index ?? group[0].index, adjusted: true };
  }

  const outboundPick = pickTransport(outbound);
  const returnPick = pickTransport(returns);
  if (outboundPick.adjusted || returnPick.adjusted) budgetAdjusted = true;

  return {
    hotelIndex,
    outboundIndex: outboundPick.index,
    returnIndex: returnPick.index,
    budgetAdjusted,
    hotelReason,
    transportReason:
      outboundPick.adjusted || returnPick.adjusted
        ? "The cheapest listed fare was chosen to stay near the planned transport share."
        : null,
  };
}

/** The per-night price the selected hotel contributes to the budget. */
export function selectedHotelPrice(
  hotels: CleanHotel[],
  selection: OptionSelection,
): { price: number | null; source: string | null } {
  const hotel = selection.hotelIndex === null ? null : hotels[selection.hotelIndex];
  if (!hotel) return { price: null, source: null };
  return { price: usablePrice(hotel.pricePerNight), source: hotel.sourceUrl ?? null };
}

/** The per-person fare the selected outbound transport contributes. */
export function selectedTransportFare(
  transport: CleanTransport[],
  selection: OptionSelection,
): { fare: number | null; source: string | null } {
  const option =
    selection.outboundIndex === null ? null : transport[selection.outboundIndex];
  if (!option) return { fare: null, source: null };
  return { fare: usablePrice(option.fare), source: option.sourceUrl ?? null };
}

export function foodPriceStats(foodDays: CleanFoodDay[]): {
  count: number;
  medianInr: number | null;
  currency: string | null;
} {
  const prices: number[] = [];
  let currency: string | null = null;
  for (const day of foodDays) {
    for (const place of [day.breakfast, day.lunch, day.dinner, day.snacks]) {
      const legacy =
        !place?.currency || place.currency === "INR" ? place?.typicalPrice : null;
      const price = usablePrice(place?.priceInr ?? legacy ?? null);
      if (price === null) continue;
      prices.push(price);
      if (!currency && place?.currency) currency = place.currency;
    }
  }
  if (!prices.length) return { count: 0, medianInr: null, currency };
  prices.sort((a, b) => a - b);
  const middle = Math.floor(prices.length / 2);
  const median =
    prices.length % 2 === 0
      ? Math.round((prices[middle - 1] + prices[middle]) / 2)
      : prices[middle];
  return { count: prices.length, medianInr: median, currency };
}

export function averageMealPrice(foodDays: CleanFoodDay[]): number | null {
  return foodPriceStats(foodDays).medianInr;
}
