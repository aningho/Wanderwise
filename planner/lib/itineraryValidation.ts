import type { ItineraryItem, TripPlan } from "@/lib/schemas/plan";
import type { DailyWeather } from "@/lib/schemas/weather";

export type ItineraryWarning = {
  day: number;
  itemId: string | null;
  message: string;
  severity: "warning" | "error";
};

function minutes(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})/.exec(value);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function averageTravelMinutes(value: string | null): number {
  if (!value) return 0;
  const numbers = value.match(/\d+/g)?.map(Number) ?? [];
  if (!numbers.length) return 0;
  return numbers.reduce((sum, item) => sum + item, 0) / numbers.length;
}

function dayName(date: string | null): string | null {
  if (!date) return null;
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(parsed);
}

function itemLabel(item: ItineraryItem): string {
  return item.place || "this stop";
}

/**
 * A deliberately conservative checker. It never changes the plan by itself;
 * it gives the UI (and a possible Gemini correction) a list of exact problems.
 */
export function validateItinerary(
  plan: Pick<TripPlan, "days">,
  options: {
    pace?: string;
    weatherByDate?: Record<string, DailyWeather>;
  } = {},
): ItineraryWarning[] {
  const warnings: ItineraryWarning[] = [];

  for (const day of plan.days) {
    const items = [...day.items].sort(
      (a, b) => (minutes(a.startTime) ?? 0) - (minutes(b.startTime) ?? 0),
    );
    const weekday = dayName(day.date);

    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      const start = minutes(item.startTime);
      const end = minutes(item.endTime);
      if (start === null || end === null) continue;

      if (end <= start) {
        warnings.push({
          day: day.day,
          itemId: item.id,
          message: `${itemLabel(item)} ends at or before it starts.`,
          severity: "error",
        });
      }

      if (index > 0) {
        const previous = items[index - 1];
        const previousEnd = minutes(previous.endTime);
        if (previousEnd !== null && start < previousEnd) {
          warnings.push({
            day: day.day,
            itemId: item.id,
            message: `${itemLabel(item)} overlaps the previous stop.`,
            severity: "error",
          });
        } else if (previousEnd !== null) {
          const needed = averageTravelMinutes(previous.travelTimeToNext);
          if (start - previousEnd < needed) {
            warnings.push({
              day: day.day,
              itemId: item.id,
              message: `${itemLabel(item)} starts before the estimated ${Math.round(needed)} min travel from ${itemLabel(previous)}.`,
              severity: "warning",
            });
          }
          if (
            start - previousEnd > 90 &&
            previous.type !== "rest" &&
            item.type !== "transport"
          ) {
            warnings.push({
              day: day.day,
              itemId: item.id,
              message: `There is an unexplained ${start - previousEnd} min gap before ${itemLabel(item)}. Plan a rest, meal or nearby stop.`,
              severity: "warning",
            });
          }
        }
      }

      if (item.type === "food") {
        const inMealWindow =
          (start >= 7 * 60 + 30 && start <= 10 * 60 + 30) ||
          (start >= 12 * 60 + 30 && start <= 15 * 60) ||
          (start >= 19 * 60 + 30 && start <= 22 * 60);
        if (!inMealWindow) {
          warnings.push({
            day: day.day,
            itemId: item.id,
            message: `${itemLabel(item)} is outside the usual breakfast, lunch or dinner window.`,
            severity: "warning",
          });
        }
      }

      const pace = options.pace ?? "Balanced";
      const window =
        pace === "Relaxed"
          ? { start: 9 * 60, end: 20 * 60 + 30 }
          : pace === "Packed"
            ? { start: 7 * 60 + 30, end: 22 * 60 + 30 }
            : { start: 8 * 60 + 30, end: 21 * 60 + 30 };
      if (start < window.start || end > window.end) {
        warnings.push({
          day: day.day,
          itemId: item.id,
          message: `${itemLabel(item)} is outside the ${pace.toLowerCase()} pace window.`,
          severity: "warning",
        });
      }

      if (item.hoursStatus === "found") {
        const opens = item.opensAt ? minutes(item.opensAt) : null;
        const closes = item.closesAt ? minutes(item.closesAt) : null;
        if (opens !== null && start < opens) {
          warnings.push({
            day: day.day,
            itemId: item.id,
            message: `${itemLabel(item)} is scheduled before it opens at ${item.opensAt}.`,
            severity: "error",
          });
        }
        if (closes !== null && end > closes) {
          warnings.push({
            day: day.day,
            itemId: item.id,
            message: `${itemLabel(item)} is scheduled after it closes at ${item.closesAt}.`,
            severity: "error",
          });
        }
        if (closes !== null && start > closes - 30) {
          warnings.push({
            day: day.day,
            itemId: item.id,
            message: `${itemLabel(item)} may miss last entry (about 30–60 minutes before closing).`,
            severity: "warning",
          });
        }
        if (
          weekday &&
          item.closedDays?.some((closed) => closed.toLowerCase() === weekday.toLowerCase())
        ) {
          warnings.push({
            day: day.day,
            itemId: item.id,
            message: `${itemLabel(item)} is usually closed on ${weekday}.`,
            severity: "error",
          });
        }
      }

      const weather = day.date ? options.weatherByDate?.[day.date] : undefined;
      if (
        weather &&
        (weather.rainChance ?? 0) >= 60 &&
        item.type === "attraction" &&
        start >= 10 * 60 &&
        start <= 17 * 60
      ) {
        warnings.push({
          day: day.day,
          itemId: item.id,
          message: `Rain is likely (${weather.rainChance}%) while ${itemLabel(item)} is outdoors. Have an indoor backup.`,
          severity: "warning",
        });
      }
      if (
        weather &&
        (weather.highC ?? 0) >= 38 &&
        item.type === "attraction" &&
        start >= 12 * 60 &&
        start <= 16 * 60
      ) {
        warnings.push({
          day: day.day,
          itemId: item.id,
          message: `Extreme midday heat (${weather.highC}°C) — add a rest/indoor block or move ${itemLabel(item)} earlier.`,
          severity: "warning",
        });
      }
    }
  }

  return warnings;
}
