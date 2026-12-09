import { money } from "@/lib/budget";
import { computeBudget, computationToBudget } from "@/lib/budget/compute";
import type { ItineraryText, DayText } from "@/lib/schemas/itinerary-text";
import type { PlannedDay } from "@/lib/places/types";
import type { DayPlan, ItineraryItem, TripPlanContent } from "@/lib/schemas/plan";
import type { TripRequest } from "@/lib/schemas/tripRequest";
import type { TripTargets } from "@/lib/ai/trip-targets";
import { visitMinutesFor } from "@/lib/routing/config";
import { dayTheme, mealSuggestion, tipForPlace } from "@/lib/itinerary/template-writer";

/**
 * Turn text-only model output into a plan item, then let the routing layer own
 * every time, order and travel field.
 *
 * The model names a placeId for each description, so a description can only ever
 * attach to the place the application chose. Anything the model omitted falls
 * back to deterministic text. Nothing the model wrote can move a stop.
 */

export type AssembledStop = {
  placeId: string;
  description: string;
  tip: string;
};

/** Map of placeId -> text, from one day of model output. */
export function textByPlaceId(days: DayText[]): Map<string, AssembledStop> {
  const map = new Map<string, AssembledStop>();
  for (const day of days) {
    for (const stop of day.stops) {
      const description = stop.description.trim();
      if (!description) continue;
      map.set(stop.placeId, {
        placeId: stop.placeId,
        description,
        tip: stop.tip?.trim() ?? "",
      });
    }
  }
  return map;
}

/**
 * Build the day objects: one attraction item per planned place, in the planned
 * order, with template text where the model had nothing usable.
 *
 * Times here are provisional. `applyRoutingToDays` re-times everything from the
 * matrix, which is why they are evenly spaced placeholders rather than guesses.
 */
export function assembleDays(input: {
  plannedDays: PlannedDay[];
  targets: TripTargets;
  text?: Map<string, AssembledStop>;
  dayText?: DayText[];
  dates?: Map<number, string | null>;
  destinationName: string;
}): DayPlan[] {
  const themeByDay = new Map((input.dayText ?? []).map((day) => [day.day, day]));

  return input.plannedDays.map((planned) => {
    const modelDay = themeByDay.get(planned.day);
    const theme = modelDay
      ? { title: modelDay.title.trim(), summary: modelDay.summary.trim() }
      : dayTheme({
          day: planned.day,
          availability: planned.availability,
          destination: input.destinationName,
        });

    const mealLabels = modelDay?.mealSuggestions ?? [];
    const mealsBySlot = new Map(
      ["breakfast", "lunch", "dinner", "snacks"].map((slot, index) => [
        slot,
        mealLabels[index]?.trim() || null,
      ]),
    );

    const items: ItineraryItem[] = [];
    let cursor = 9 * 60;

    for (const place of planned.places) {
      const minutes = visitMinutesFor({
        name: place.name,
        types: place.types,
        primaryType: place.primaryType,
      });
      const written = input.text?.get(place.placeId);
      const description =
        written?.description ?? `A sightseeing stop at ${place.name}. Plan about ${minutes} min.`;
      const tip =
        written?.tip ||
        tipForPlace({ name: place.name, type: place.primaryType ?? place.types[0] });

      items.push({
        id: `stop-d${planned.day}-${place.placeId.replace(/[^a-zA-Z0-9]/g, "").slice(-10)}`,
        startTime: clock(cursor),
        endTime: clock(cursor + minutes),
        place: place.name,
        type: "attraction",
        lat: null,
        lng: null,
        travelTimeToNext: null,
        transportMode: "Walking",
        cost: money(0),
        tip,
        // The description and the practical tip are the two text fields the UI
        // shows; keep both without changing the item shape.
        description,
        alternatives: [],
        placeId: place.placeId,
        generic: false,
      });
      cursor += minutes + 15;
    }

    for (const extra of planned.extras) {
      const minutes = visitMinutesFor({ name: extra.name, extraKind: extra.kind });
      items.push({
        id: `extra-d${planned.day}-${(extra.place?.placeId ?? extra.kind).replace(/[^a-zA-Z0-9]/g, "").slice(-10)}`,
        startTime: clock(cursor),
        endTime: clock(cursor + minutes),
        place: extra.name,
        type: "attraction",
        lat: null,
        lng: null,
        travelTimeToNext: null,
        transportMode: "Walking",
        cost: money(0),
        tip: tipForPlace({ name: extra.name, extraKind: extra.kind }),
        description: extra.name,
        alternatives: [],
        placeId: extra.place?.placeId,
        generic: extra.generic,
      });
      cursor += minutes + 15;
    }

    const meals = mealSlotsFor(planned.availability);
    for (const meal of meals) {
      items.push({
        id: `meal-d${planned.day}-${meal.slot}`,
        startTime: meal.start,
        endTime: meal.end,
        place:
          mealsBySlot.get(meal.slot) ??
          mealSuggestion({
            slot: meal.slot as "breakfast" | "lunch" | "dinner" | "snacks",
            destination: input.destinationName,
          }),
        type: "food",
        lat: null,
        lng: null,
        travelTimeToNext: null,
        transportMode: "Walking",
        cost: money(0),
        tip: "A local dish stop, not a confirmed restaurant. Ask your stay for a favourite place.",
        alternatives: [],
      });
    }

    return {
      day: planned.day,
      date: input.dates?.get(planned.day) ?? null,
      title: theme.title || dayTheme({
        day: planned.day,
        availability: planned.availability,
        destination: input.destinationName,
      }).title,
      summary:
        theme.summary ||
        dayTheme({
          day: planned.day,
          availability: planned.availability,
          destination: input.destinationName,
        }).summary,
      items: items.sort((a, b) => a.startTime.localeCompare(b.startTime)),
    };
  });
}

function clock(minutes: number): string {
  const total = ((Math.round(minutes) % (24 * 60)) + 24 * 60) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function mealSlotsFor(availability: "full" | "arrival" | "departure") {
  if (availability === "arrival") {
    return [
      { slot: "lunch", start: "13:00", end: "14:00" },
      { slot: "dinner", start: "20:00", end: "21:00" },
    ];
  }
  if (availability === "departure") {
    return [
      { slot: "breakfast", start: "08:00", end: "09:00" },
      { slot: "snacks", start: "11:00", end: "11:30" },
    ];
  }
  return [
    { slot: "breakfast", start: "08:00", end: "09:00" },
    { slot: "lunch", start: "13:00", end: "14:00" },
    { slot: "snacks", start: "17:00", end: "17:30" },
    { slot: "dinner", start: "20:00", end: "21:00" },
  ];
}

/** The non-itinerary parts of the plan, which stay deterministic. */
export function planShell(input: {
  request: TripRequest;
  destination: { name: string; region: string; country: string };
  targets: TripTargets;
  text?: ItineraryText | null;
}): Pick<
  TripPlanContent,
  | "destination"
  | "assumptions"
  | "facts"
  | "transport"
  | "accommodation"
  | "budget"
  | "safety"
  | "documents"
  | "backupPlans"
  | "map"
  | "sources"
  | "food"
> {
  const traveller = input.request.people ?? 1;
  return {
    destination: {
      name: input.destination.name,
      region: input.destination.region,
      country: input.destination.country,
      lat: null,
      lng: null,
      summary:
        input.text?.destination.summary ||
        `A ${input.targets.pace.toLowerCase()} trip to ${input.destination.name}.`,
      whyChosen:
        input.text?.destination.whyChosen || "This is the destination you selected for this trip.",
    },
    assumptions:
      input.text?.interestNotes?.length
        ? input.text.interestNotes.slice(0, 6)
        : [],
    facts: {
      startDate: input.request.startDate ?? null,
      endDate: input.request.endDate ?? null,
      days: input.targets.days,
      travellers: traveller,
      tripType: input.request.travelType ?? "Round Trip",
    },
    transport: {
      toDestination: {
        mode: input.request.travelModes?.find((mode) => mode !== "No preference") ?? "Train",
        duration: "Check times with the operator",
        cost: money(0),
        notes: "Book directly with the operator.",
      },
      fromDestination: {
        mode: input.request.travelModes?.find((mode) => mode !== "No preference") ?? "Train",
        duration: "Check times with the operator",
        cost: money(0),
        notes: "Book directly with the operator.",
      },
      local: [],
    },
    accommodation: [],
    food: {
      perDay: [],
      dietaryNotes: [],
    },
    budget: {
      // Real numbers from the deterministic cost table, never an empty list:
      // an empty budget is what printed ₹0 while the target stayed visible.
      ...computationToBudget(
        computeBudget({ request: input.request, targets: input.targets }),
        input.request.budgetStyle ?? "Balanced",
        traveller,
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
      emergencyNumbers: [],
      lastUpdated: new Date().toISOString().slice(0, 10),
      sources: [],
    },
    documents: { checklist: [], visaNotes: "" },
    backupPlans: [],
    map: { center: null, pins: [] },
    sources: [],
  };
}
