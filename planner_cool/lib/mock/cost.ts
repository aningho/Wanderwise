import type { MockDestination } from "@/lib/mock/data";
import type { TripRequest } from "@/lib/schemas/tripRequest";

export type MockBudgetStyle = "Budget-friendly" | "Balanced" | "Premium" | "Luxury";

export const MEAL_COST: Record<MockBudgetStyle, number> = {
  "Budget-friendly": 550,
  Balanced: 850,
  Premium: 1400,
  Luxury: 2200,
};

export const SHOPPING_PER_DAY: Record<MockBudgetStyle, number> = {
  "Budget-friendly": 300,
  Balanced: 500,
  Premium: 800,
  Luxury: 1200,
};

export const LOCAL_TRANSPORT_COST: Record<string, number> = {
  Walking: 0,
  "Public bus": 80,
  "Auto/Taxi": 300,
  "Cab apps": 450,
  "Rented bike/scooter": 400,
  "Own vehicle": 250,
};

export const MODE_FACTOR: Record<string, number> = {
  Flight: 1.3,
  Train: 0.7,
  Bus: 0.5,
  Car: 0.9,
  Others: 1,
};

export function normalizeStyle(value?: string): MockBudgetStyle {
  if (value === "Budget-friendly" || value === "Premium" || value === "Luxury") return value;
  return "Balanced";
}

export function isDestinationNear(destination: MockDestination, from?: string): boolean {
  if (!from) return false;
  const normalized = from.toLowerCase();
  return destination.nearHubs.some((hub) => normalized.includes(hub));
}

export function chooseMode(request: TripRequest, destination: MockDestination): string {
  const preferred = request.travelModes?.find((mode) => mode !== "No preference");
  return preferred ?? destination.defaultMode;
}

export function chooseLocalMode(request: TripRequest, destination: MockDestination): string {
  const preferred = request.localTransport?.find((mode) => mode !== "No preference");
  return preferred ?? destination.localMode;
}

export function chooseHotel(
  destination: MockDestination,
  request: TripRequest,
  style: MockBudgetStyle,
) {
  const wanted = (request.accommodation ?? []).filter((item) => item !== "Any");
  let options = destination.hotels;
  if (wanted.length) {
    const filtered = options.filter((hotel) => (wanted as readonly string[]).includes(hotel.style));
    if (filtered.length) options = filtered;
  }
  options = [...options].sort((a, b) => a.rate - b.rate);

  if (style === "Luxury") return options[options.length - 1];
  if (style === "Premium") return options[Math.min(2, options.length - 1)];
  if (style === "Budget-friendly") return options[0];
  return options[Math.min(1, options.length - 1)];
}

function styleOrder(style: MockBudgetStyle): MockBudgetStyle[] {
  if (style === "Luxury") return ["Luxury", "Premium", "Balanced", "Budget-friendly"];
  if (style === "Premium") return ["Premium", "Balanced", "Budget-friendly"];
  if (style === "Balanced") return ["Balanced", "Budget-friendly"];
  return ["Budget-friendly"];
}

function visaFee(request: TripRequest): number {
  return request.documents?.visaRequired === "Yes" &&
    (request.documents?.nationality ?? "India") !== "India"
    ? 3000
    : 0;
}

export function activitiesPerPerson(destination: MockDestination, days: number): number {
  let total = 0;
  for (let index = 0; index < days; index += 1) {
    const start = index * 2;
    total += destination.attractions[start % destination.attractions.length].cost;
    total += destination.attractions[(start + 1) % destination.attractions.length].cost;
  }
  return total;
}

export function estimateGroupTotal(input: {
  destination: MockDestination;
  request: TripRequest;
  days: number;
  people: number;
  style: MockBudgetStyle;
}): number {
  const { destination, request, days, people, style } = input;
  const near = isDestinationNear(destination, request.from);
  const travel = near || !request.from ? destination.nearTravel : destination.farTravel;
  const mode = chooseMode(request, destination);
  const localMode = chooseLocalMode(request, destination);
  const hotel = chooseHotel(destination, request, style);
  const nights = Math.max(1, days - 1);
  const rooms = hotel.style === "Hostel" ? people : Math.ceil(people / 2);
  const roundTrip = request.travelType === "One Way" ? 1 : 2;

  const accommodation = hotel.rate * nights * rooms;
  const food = MEAL_COST[style] * days * people;
  const activities = activitiesPerPerson(destination, days) * people;
  const shopping = SHOPPING_PER_DAY[style] * days * people;
  const otherPerPerson =
    (request.health?.travelInsurance === "Yes" ? 0 : 300) + 200 + visaFee(request);
  const travelPerPerson = travel.cost * (MODE_FACTOR[mode] ?? 1) * roundTrip;
  const local = (LOCAL_TRANSPORT_COST[localMode] ?? 200) * days * people;

  const subtotal =
    accommodation +
    food +
    activities +
    shopping +
    otherPerPerson * people +
    travelPerPerson * people +
    local;

  return Math.round(subtotal * 1.1);
}

/** Prefer the requested style, but downgrade until the estimate fits the budget. */
export function pickStyleForBudget(
  request: TripRequest,
  destination: MockDestination,
  days: number,
  people: number,
): MockBudgetStyle {
  const requested = normalizeStyle(request.budgetStyle);
  if (!request.budget) return requested;

  const target =
    request.budgetMode === "per_person" ? request.budget * people : request.budget;

  for (const style of styleOrder(requested)) {
    const estimate = estimateGroupTotal({ destination, request, days, people, style });
    if (estimate <= target * 1.02) return style;
  }
  return "Budget-friendly";
}
