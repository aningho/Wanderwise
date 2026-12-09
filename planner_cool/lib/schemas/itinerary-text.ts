import { z } from "zod";

/**
 * The itinerary call asks for text only.
 *
 * Places, order, times and travel minutes are computed deterministically by the
 * routing layer and injected afterwards. Asking a model for them was the main
 * source of duplicate, reordered and invented stops, and it made the answer far
 * longer than it needed to be. This schema is intentionally small.
 */

export const stopTextSchema = z.object({
  /** The placeId from the input, so text can never attach to the wrong place. */
  placeId: z.string(),
  description: z.string(),
  tip: z.string().nullable(),
});

export const dayTextSchema = z.object({
  day: z.number().int(),
  title: z.string(),
  summary: z.string(),
  stops: z.array(stopTextSchema),
  mealSuggestions: z.array(z.string()),
});

export const itineraryTextSchema = z.object({
  destination: z.object({
    summary: z.string(),
    whyChosen: z.string(),
  }),
  days: z.array(dayTextSchema),
  /** Free-text interests the traveller wrote, turned into useful notes. */
  interestNotes: z.array(z.string()),
});

export type ItineraryText = z.infer<typeof itineraryTextSchema>;
export type DayText = z.infer<typeof dayTextSchema>;
export type StopText = z.infer<typeof stopTextSchema>;

/** What one text-only itinerary call is allowed to spend. */
export const ITINERARY_MAX_OUTPUT_TOKENS = 8_192;
export const REPAIR_MAX_OUTPUT_TOKENS = 3_072;

/**
 * The text is unusable if a day has no title, or most of its stops have no
 * description. That is what triggers the single escalation and the template
 * fallback, never a schema failure alone.
 */
export function textIsUsable(text: ItineraryText): boolean {
  if (!text.days.length) return false;
  let described = 0;
  let stops = 0;
  for (const day of text.days) {
    if (!day.title.trim()) return false;
    for (const stop of day.stops) {
      stops += 1;
      if (stop.description.trim().length >= 12) described += 1;
    }
  }
  if (stops === 0) return true;
  return described / stops >= 0.8;
}

/** Every stop the model was expected to describe, per day. */
export type ExpectedStops = Map<number, string[]>;

/**
 * Deterministic repair before any model is asked again.
 *
 * Checks exactly what a second call could fix: a missing day title, a missing
 * day summary, and stops with no description. Returns the day numbers plus one
 * instruction line per problem. An empty list means no repair call at all.
 */
export function textGaps(text: ItineraryText, expected: ExpectedStops): {
  days: number[];
  instructions: string[];
} {
  const days = new Set<number>();
  const instructions: string[] = [];
  const byDay = new Map(text.days.map((day) => [day.day, day]));

  for (const [dayNumber, placeIds] of expected.entries()) {
    const day = byDay.get(dayNumber);
    if (!day) {
      days.add(dayNumber);
      instructions.push(`Day ${dayNumber}: no day text was returned.`);
      continue;
    }
    if (!day.title.trim()) {
      days.add(dayNumber);
      instructions.push(`Day ${dayNumber}: the title is empty.`);
    }
    if (!day.summary.trim()) {
      days.add(dayNumber);
      instructions.push(`Day ${dayNumber}: the summary is empty.`);
    }

    const described = new Set(
      day.stops.filter((stop) => stop.description.trim().length >= 12).map((stop) => stop.placeId),
    );
    const missing = placeIds.filter((id) => !described.has(id));
    if (missing.length) {
      days.add(dayNumber);
      instructions.push(
        `Day ${dayNumber}: describe these placeIds: ${missing.slice(0, 6).join(", ")}.`,
      );
    }
  }

  return { days: [...days].sort((a, b) => a - b), instructions };
}
