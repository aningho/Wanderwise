import { money } from "@/lib/budget";
import { computeBudget, computationToBudget } from "@/lib/budget/compute";
import { addDays } from "@/lib/dates";
import {
  MEAL_COST_RANGE,
  TRANSPORT_COST_RANGE,
  tierFor,
} from "@/lib/enrichment/fallback";
import type { PlannedDay } from "@/lib/places/types";
import type {
  DayPlan,
  ItineraryItem,
  TripPlanContent,
} from "@/lib/schemas/plan";
import type { TripRequest } from "@/lib/schemas/tripRequest";
import type { TripTargets } from "@/lib/ai/trip-targets";
import { visitMinutesFor } from "@/lib/routing/config";
import {
  dayTheme,
  describePlace,
  mealSuggestion,
  tipForPlace,
} from "@/lib/itinerary/template-writer";

/**
 * Build a complete, correctly timed plan without any model call.
 *
 * Used when every Gemini model is unavailable, when the task's call budget is
 * spent, or when a plan was created in degraded mode and later needs to be
 * rendered again. Times and order come from the routing layer; this module only
 * supplies text and the non-itinerary sections.
 */
export function buildDegradedPlan(input: {
  request: TripRequest;
  destination: { name: string; region: string; country: string };
  targets: TripTargets;
  plannedDays: PlannedDay[];
  /** Ordered item lists from the routing layer, keyed by day number. */
  routedDays?: Map<number, ItineraryItem[]>;
  startDate?: string | null;
}): TripPlanContent {
  const destination = input.destination;
  const days = input.targets.days;
  const tier = tierFor(input.request.budgetStyle);
  const mealRange = MEAL_COST_RANGE[tier];
  // Three meals a day, per person; the food card is written per person.
  const mealCost = Math.round(((mealRange.low + mealRange.high) / 2) * 3);
  const travelMode =
    input.request.travelModes?.find((mode) => mode !== "No preference") ?? "Train";
  const transportRange =
    TRANSPORT_COST_RANGE[tier][
      travelMode as keyof (typeof TRANSPORT_COST_RANGE)[typeof tier]
    ] ?? TRANSPORT_COST_RANGE[tier].Train;
  const transportCost = Math.round((transportRange.low + transportRange.high) / 2);

  const dayPlans: DayPlan[] = Array.from({ length: days }, (_, index) => {
    const dayNumber = index + 1;
    const planned = input.plannedDays.find((day) => day.day === dayNumber);
    const availability =
      planned?.availability ??
      (days > 1 && dayNumber === 1
        ? "arrival"
        : days > 1 && dayNumber === days
          ? "departure"
          : "full");
    const theme = dayTheme({ day: dayNumber, availability, destination: destination.name });
    const routed = input.routedDays?.get(dayNumber);
    const items = routed ?? itemsFromPlannedDay(dayNumber, planned, mealCost);

    return {
      day: dayNumber,
      date: input.startDate ? addDays(input.startDate, index) : null,
      title: theme.title,
      summary: theme.summary,
      items,
      dayTravelMinutes: items
        .filter((item) => item.type === "travel")
        .reduce((sum, item) => sum + (item.minutes ?? 0), 0),
    };
  });

  return {
    destination: {
      name: destination.name,
      region: destination.region,
      country: destination.country,
      lat: null,
      lng: null,
      summary: `A ${days}-day ${input.targets.pace.toLowerCase()} trip to ${destination.name}. Times and travel estimates are computed from the places you chose.`,
      whyChosen: "This is the destination you selected for this trip.",
    },
    assumptions: [
      "Descriptions are simplified because the writing model was unavailable. Places, opening hours, order and travel times are real.",
    ],
    facts: {
      startDate: input.startDate ?? null,
      endDate: input.startDate ? addDays(input.startDate, days - 1) : null,
      days,
      travellers: input.request.people ?? 1,
      tripType: input.request.travelType ?? "Round Trip",
    },
    days: dayPlans,
    transport: {
      toDestination: {
        mode: travelMode,
        duration: "Check times with the operator",
        cost: money(transportCost),
        notes: "A budget-style estimate; confirm the fare with the operator.",
      },
      fromDestination: {
        mode: travelMode,
        duration: "Check times with the operator",
        cost: money(transportCost),
        notes: "A budget-style estimate; confirm the fare with the operator.",
      },
      local: [],
    },
    accommodation: [],
    food: {
      perDay: dayPlans.map((day) => ({
        day: day.day,
        breakfast: mealSuggestion({ slot: "breakfast", destination: destination.name }),
        lunch: mealSuggestion({ slot: "lunch", destination: destination.name }),
        dinner: mealSuggestion({ slot: "dinner", destination: destination.name }),
        snacks: mealSuggestion({ slot: "snacks", destination: destination.name }),
        mustTry: [],
        mealCost: money(mealCost),
        flags: [
          input.request.foodPreference &&
          input.request.foodPreference !== "No preference"
            ? `Preference: ${input.request.foodPreference}. Confirm ingredients.`
            : "Ask about ingredients and cross-contamination if you have allergies.",
        ],
        backup: "If your first choice is closed, ask your stay for a nearby option.",
      })),
      dietaryNotes: [],
    },
    budget: {
      ...computationToBudget(
        computeBudget({ request: input.request, targets: input.targets }),
        input.request.budgetStyle ?? "Balanced",
        input.request.people ?? 1,
      ),
      cutCosts: [],
    },
    safety: {
      weather: [],
      hazards: [],
      advisories: [],
      activityRisks: [],
      health: [],
      localLaws: [],
      emergencyNumbers: [
        { label: "All emergencies (India)", number: "112" },
        { label: "Ambulance (India)", number: "108" },
        { label: "Police (India)", number: "100" },
      ],
      lastUpdated: new Date().toISOString().slice(0, 10),
      sources: [],
    },
    documents: { checklist: [], visaNotes: "" },
    backupPlans: [],
    map: { center: null, pins: [] },
    sources: [],
  };
}

/** Deterministic items when the routing layer was skipped (no coordinates). */
function itemsFromPlannedDay(
  day: number,
  planned: PlannedDay | undefined,
  mealCost: number,
): ItineraryItem[] {
  const slots = ["09:30", "11:15", "15:00", "16:30", "18:00"];
  const meals = [
    { start: "08:00", end: "09:00", place: "Breakfast", type: "food" as const },
    { start: "13:00", end: "14:00", place: "Lunch", type: "food" as const },
    { start: "20:00", end: "21:15", place: "Dinner", type: "food" as const },
  ];

  if (!planned) {
    return meals.map((meal) => ({
      id: `template-meal-d${day}-${meal.place.toLowerCase()}`,
      startTime: meal.start,
      endTime: meal.end,
      place: meal.place,
      type: meal.type,
      lat: null,
      lng: null,
      travelTimeToNext: null,
      transportMode: "Walking",
      cost: money(Math.round(mealCost / 3)),
      tip: "A flexible meal slot, not a confirmed restaurant. Ask your stay for a nearby favourite.",
      description: "A meal slot kept open because no place data was available.",
      alternatives: [],
    }));
  }

  const items: ItineraryItem[] = [];

  planned.places.forEach((place, index) => {
    const start = slots[index % slots.length];
    const [hour, minute] = start.split(":").map(Number);
    const endMinutes = hour * 60 + minute + visitMinutesFor({
      name: place.name,
      types: place.types,
      primaryType: place.primaryType,
    });
    const end = `${String(Math.floor(endMinutes / 60) % 24).padStart(2, "0")}:${String(endMinutes % 60).padStart(2, "0")}`;
    items.push({
      id: `template-d${day}-${place.placeId.replace(/[^a-zA-Z0-9]/g, "").slice(-8)}`,
      startTime: start,
      endTime: end,
      place: place.name,
      type: "attraction",
      lat: null,
      lng: null,
      travelTimeToNext: null,
      transportMode: "Walking",
      cost: money(0),
      tip: tipForPlace({ name: place.name, type: place.primaryType ?? place.types[0] }),
      alternatives: [],
      placeId: place.placeId,
      generic: false,
    });
  });

  for (const meal of meals) {
    items.push({
      id: `template-meal-d${day}-${meal.place.toLowerCase()}`,
      startTime: meal.start,
      endTime: meal.end,
      place: meal.place,
      type: meal.type,
      lat: null,
      lng: null,
      travelTimeToNext: null,
      transportMode: "Walking",
      cost: money(Math.round(mealCost / 3)),
      tip: "A local dish stop, not a confirmed restaurant. Ask your stay for a favourite place.",
      alternatives: [],
    });
  }

  return items.sort((a, b) => a.startTime.localeCompare(b.startTime));
}

/** Description text used by the UI when only a name is available. */
export function templateDescription(name: string): string {
  return describePlace({ name });
}
