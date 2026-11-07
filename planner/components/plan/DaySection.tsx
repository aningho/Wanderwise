"use client";

import { useState } from "react";
import {
  ArrowRight,
  BedDouble,
  Bus,
  CalendarDays,
  Clock,
  Coffee,
  Cloud,
  CloudRain,
  Lightbulb,
  MapPin,
  Pencil,
  Save,
  Sun,
  Trash2,
  Utensils,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { formatDate } from "@/lib/dates";
import { moneyLabel } from "@/lib/format";
import type { ItineraryItem, TripPlan } from "@/lib/schemas/plan";
import type { DailyWeather } from "@/lib/schemas/weather";
import { cn } from "@/lib/utils";
import { CostBadge, PlanSection } from "@/components/plan/PlanSection";

const typeMeta: Record<
  ItineraryItem["type"],
  { label: string; icon: LucideIcon; className: string }
> = {
  attraction: {
    label: "Attraction",
    icon: MapPin,
    className: "bg-violet-100 text-violet-700",
  },
  food: {
    label: "Food",
    icon: Utensils,
    className: "bg-amber-100 text-amber-700",
  },
  stay: {
    label: "Stay",
    icon: BedDouble,
    className: "bg-sky-100 text-sky-700",
  },
  transport: {
    label: "Transport",
    icon: Bus,
    className: "bg-cyan-100 text-cyan-700",
  },
  rest: {
    label: "Rest",
    icon: Coffee,
    className: "bg-emerald-100 text-emerald-700",
  },
};

function WeatherChip({ weather }: { weather: DailyWeather }) {
  const Icon = (weather.rainChance ?? 0) >= 40 ? CloudRain : (weather.weatherCode ?? 0) <= 2 ? Sun : Cloud;
  return (
    <span
      className="inline-flex flex-wrap items-center gap-1 rounded-full border border-border bg-white/55 px-2 py-1 text-[9px] font-semibold text-ink"
      title={`${weather.summary} · checked ${formatDate(weather.checkedAt.slice(0, 10))}`}
    >
      <Icon className="h-3 w-3 text-accent" aria-hidden="true" />
      {weather.highC === null ? "NA" : `${Math.round(weather.highC)}°`}
      {weather.lowC === null ? "" : ` / ${Math.round(weather.lowC)}°C`}
      {weather.rainChance === null ? "" : ` · ${weather.rainChance}% rain`}
      {weather.sunrise ? ` · ↑ ${weather.sunrise.slice(-5)}` : ""}
      {weather.sunset ? ` · ↓ ${weather.sunset.slice(-5)}` : ""}
      {weather.typical ? " · typical" : ""}
    </span>
  );
}

function blockForStart(value: string): string {
  const [hours, minutes] = value.split(":").map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return "Planned";
  const total = hours * 60 + minutes;
  if (total < 12 * 60 + 30) return "Morning";
  if (total < 17 * 60) return "Afternoon";
  if (total < 19 * 60 + 30) return "Evening";
  return "Night";
}

function syncMapPins(plan: TripPlan): TripPlan {
  const pins = plan.days.flatMap((day) =>
    day.items
      .filter((item) => item.lat !== null && item.lng !== null)
      .map((item) => ({
        name: item.place,
        lat: item.lat as number,
        lng: item.lng as number,
        day: day.day,
      })),
  );
  return { ...plan, map: { ...plan.map, pins } };
}

function ItemRow({
  item,
  dayNumber,
  changed,
  onSaveTimes,
  onRemove,
  onSwap,
}: {
  item: ItineraryItem;
  dayNumber: number;
  changed: boolean;
  onSaveTimes: (start: string, end: string) => void;
  onRemove: () => void;
  onSwap: (alternativeIndex: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [start, setStart] = useState(item.startTime);
  const [end, setEnd] = useState(item.endTime);
  const meta = typeMeta[item.type];
  const Icon = meta.icon;

  function openEditor() {
    setStart(item.startTime);
    setEnd(item.endTime);
    setEditing((value) => !value);
  }

  return (
    <li
      id={`item-${item.id}`}
      className={cn(
        "relative rounded-2xl border border-border bg-white/40 p-3 transition  ",
        changed && "border-accent/40 bg-accent-soft/40 ring-2 ring-accent/20 ",
      )}
    >
      <div className="flex gap-3">
        <div className="w-[68px] shrink-0 text-right">
          <p className="text-[11px] font-bold tabular-nums text-ink">{item.startTime}</p>
          <p className="text-[10px] tabular-nums text-muted">{item.endTime}</p>
          <span className="mt-1 inline-block rounded-full bg-white/60 px-1.5 py-0.5 text-[9px] font-semibold text-muted">
            Day {dayNumber}
          </span>
          <span className="mt-1 block text-[9px] font-bold uppercase tracking-wide text-accent">
            {blockForStart(item.startTime)}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex min-w-0 items-start gap-2">
              <span className={cn("mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg", meta.className)}>
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold leading-snug text-ink">{item.place}</p>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                  {meta.label}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink">
                {moneyLabel(item.cost, true)}
                <CostBadge kind={item.cost.kind} />
              </span>
              <button
                type="button"
                onClick={openEditor}
                aria-label={`Edit ${item.place}`}
                aria-expanded={editing}
                className="grid h-7 w-7 place-items-center rounded-full text-muted transition hover:bg-white/70 hover:text-accent "
              >
                {editing ? <X className="h-3.5 w-3.5" aria-hidden="true" /> : <Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
              </button>
            </div>
          </div>

          {item.tip ? (
            <p className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
              <Lightbulb className="mt-0.5 h-3 w-3 shrink-0 text-amber-500" aria-hidden="true" />
              {item.tip}
            </p>
          ) : null}

          {item.opensAt || item.closesAt || item.hoursStatus === "unknown" ? (
            <p className="mt-1 flex flex-wrap items-center gap-1 text-[10px] text-muted">
              <Clock className="h-3 w-3" aria-hidden="true" />
              {item.hoursStatus === "unknown" ? (
                <span className="text-amber-800">Timings unconfirmed, please check</span>
              ) : (
                <span>
                  Open {item.opensAt ?? "NA"}–{item.closesAt ?? "NA"}
                  {item.closedDays?.length ? ` · closed ${item.closedDays.join(", ")}` : ""}
                </span>
              )}
              {item.ticketCost ? <span>· ticket {moneyLabel(item.ticketCost)}</span> : null}
              {item.hoursSource ? (
                <span className="text-[9px] text-muted/80">· source: {item.hoursSource}</span>
              ) : null}
            </p>
          ) : null}

          {item.travelTimeToNext ? (
            <p className="mt-1.5 flex items-center gap-1.5 text-[10px] text-muted">
              <ArrowRight className="h-3 w-3 text-accent" aria-hidden="true" />
              {item.travelTimeToNext}
              {item.transportMode ? ` · ${item.transportMode}` : ""}
            </p>
          ) : null}

          {item.alternatives.length ? (
            <p className="mt-1.5 text-[10px] leading-relaxed text-muted">
              <span className="font-semibold text-ink">Alternatives:</span>{" "}
              {item.alternatives.map((alternative) => alternative.place).join(" · ")}
            </p>
          ) : null}

          {editing ? (
            <div className="mt-3 rounded-xl border border-accent/20 bg-white/60 p-3  ">
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[10px] font-semibold text-muted">
                  Start time
                  <input
                    type="time"
                    value={start}
                    onChange={(event) => setStart(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-border bg-white/80 px-2 py-1.5 text-xs text-ink outline-none focus:border-accent  "
                  />
                </label>
                <label className="text-[10px] font-semibold text-muted">
                  End time
                  <input
                    type="time"
                    value={end}
                    onChange={(event) => setEnd(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-border bg-white/80 px-2 py-1.5 text-xs text-ink outline-none focus:border-accent  "
                  />
                </label>
              </div>

              <div className="mt-2 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onSaveTimes(start, end);
                    setEditing(false);
                  }}
                  disabled={!start || !end}
                  className="btn-primary px-3 py-1.5 text-[10px]"
                >
                  <Save className="h-3 w-3" aria-hidden="true" />
                  Save times
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onRemove();
                    setEditing(false);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-300/60 bg-rose-50/80 px-3 py-1.5 text-[10px] font-semibold text-rose-700 transition hover:bg-rose-100"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  Remove
                </button>
              </div>

              {item.alternatives.length ? (
                <div className="mt-3 border-t border-border pt-2 ">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                    Swap for an alternative
                  </p>
                  <div className="mt-1.5 grid gap-1.5">
                    {item.alternatives.map((alternative, index) => (
                      <button
                        key={`${alternative.place}-${index}`}
                        type="button"
                        onClick={() => {
                          onSwap(index);
                          setEditing(false);
                        }}
                        className="rounded-lg border border-border bg-white/60 px-2.5 py-1.5 text-left text-[11px] text-ink transition hover:border-accent/40 hover:bg-white   "
                      >
                        <span className="font-semibold">{alternative.place}</span>
                        <span className="block text-[10px] text-muted">{alternative.why}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </li>
  );
}

export function DaySection({
  plan,
  changed,
  onPlanChange,
  hotelName = null,
  foodByDay = {},
  weatherByDate = {},
  weatherNote = null,
}: {
  plan: TripPlan;
  changed: string[];
  onPlanChange: (plan: TripPlan) => void;
  hotelName?: string | null;
  foodByDay?: Record<number, string[]>;
  weatherByDate?: Record<string, DailyWeather>;
  weatherNote?: string | null;
}) {
  const [activeDay, setActiveDay] = useState(plan.days[0]?.day ?? 1);
  const day = plan.days.find((item) => item.day === activeDay) ?? plan.days[0];

  function updateDayItems(update: (items: ItineraryItem[]) => ItineraryItem[]) {
    if (!day) return;
    const next: TripPlan = {
      ...plan,
      days: plan.days.map((item) =>
        item.day === day.day ? { ...item, items: update(item.items) } : item,
      ),
    };
    onPlanChange(syncMapPins(next));
  }

  function removeItem(itemId: string) {
    updateDayItems((items) => items.filter((item) => item.id !== itemId));
  }

  function saveTimes(itemId: string, startTime: string, endTime: string) {
    updateDayItems((items) =>
      items.map((item) => (item.id === itemId ? { ...item, startTime, endTime } : item)),
    );
  }

  function swapItem(itemId: string, alternativeIndex: number) {
    updateDayItems((items) =>
      items.map((item) => {
        if (item.id !== itemId) return item;
        const alternative = item.alternatives[alternativeIndex];
        if (!alternative) return item;
        const remaining = item.alternatives.filter((_, index) => index !== alternativeIndex);
        const back = {
          place: item.place,
          why: "Switch back to the original option.",
          cost: item.cost,
        };
        return {
          ...item,
          place: alternative.place,
          tip: alternative.why,
          cost: alternative.cost ?? item.cost,
          lat: null,
          lng: null,
          alternatives: [back, ...remaining].slice(0, 2),
        };
      }),
    );
  }

  return (
    <PlanSection
      id="itinerary"
      title="Day-by-day itinerary"
      subtitle="Edit a time, swap an activity or remove what you don't want."
      icon={CalendarDays}
    >
      {!plan.days.length ? (
        <p className="text-sm text-muted">No itinerary days were returned. Try regenerating the plan.</p>
      ) : (
        <>
          <div className="hidden print:block">
            {plan.days.map((printDay) => (
              <div key={printDay.day} className="mb-4 print-break">
                <h3 className="text-sm font-bold text-ink">
                  Day {printDay.day}
                  {printDay.date ? ` · ${formatDate(printDay.date)}` : ""} — {printDay.title}
                </h3>
                <p className="mt-0.5 text-xs text-muted">{printDay.summary}</p>
                <ul className="mt-1.5 space-y-0.5">
                  {printDay.items.map((printItem) => (
                    <li key={printItem.id} className="text-xs text-ink">
                      {printItem.startTime}–{printItem.endTime} · {printItem.place} ·{" "}
                      {moneyLabel(printItem.cost, true)} ({printItem.cost.kind})
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="print:hidden">
          <div
            role="tablist"
            aria-label="Itinerary days"
            className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1"
          >
            {plan.days.map((item) => {
              const active = day?.day === item.day;
              return (
                <button
                  key={item.day}
                  type="button"
                  role="tab"
                  id={`day-tab-${item.day}`}
                  aria-selected={active}
                  aria-controls={`day-panel-${item.day}`}
                  onClick={() => setActiveDay(item.day)}
                  className={cn(
                    "shrink-0 rounded-xl px-3 py-2 text-left text-[11px] font-semibold transition",
                    active
                      ? "bg-accent text-white shadow-md shadow-accent/20"
                      : "border border-border bg-white/45 text-muted hover:bg-white/70 hover:text-ink   ",
                  )}
                >
                  <span className="block">Day {item.day}</span>
                  <span className={cn("block text-[9px] font-medium", active ? "text-white/80" : "text-muted")}>
                    {item.date ? formatDate(item.date) : "Flexible date"}
                  </span>
                </button>
              );
            })}
          </div>

          {day ? (
            <div
              role="tabpanel"
              id={`day-panel-${day.day}`}
              aria-labelledby={`day-tab-${day.day}`}
              className="mt-4"
            >
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-ink">{day.title}</h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">{day.summary}</p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {day.date && weatherByDate[day.date] ? (
                    <WeatherChip weather={weatherByDate[day.date]} />
                  ) : null}
                  <span
                    className="inline-flex items-center gap-1 rounded-full bg-white/50 px-2 py-1 text-[10px] text-muted"
                    title="Ordered around pace, opening hours, travel time and weather."
                  >
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {day.items.length} stops · why this order?
                  </span>
                </div>
              </div>

              {day.items.some(
                (item) =>
                  /sunrise/i.test(`${item.place} ${item.tip}`) ||
                  (item.startTime < "06:30" && item.type === "attraction"),
              ) ? (
                <p className="mb-2 inline-flex rounded-full bg-orange-100 px-2 py-1 text-[9px] font-bold text-orange-800">
                  Sunrise day
                </p>
              ) : null}

              {weatherNote ? (
                <p className="mb-2 rounded-xl bg-amber-50/80 px-2.5 py-1.5 text-[10px] leading-relaxed text-amber-800">
                  Weather note: {weatherNote}
                </p>
              ) : null}

              {hotelName || foodByDay[day.day]?.length ? (
                <div className="mb-3 flex flex-wrap gap-2 rounded-xl border border-accent/20 bg-accent-soft/40 p-2.5 text-[10px] leading-relaxed">
                  {hotelName ? (
                    <span className="flex items-start gap-1 text-ink">
                      <BedDouble className="mt-0.5 h-3 w-3 shrink-0 text-accent" aria-hidden="true" />
                      Check in at <strong>{hotelName}</strong>
                    </span>
                  ) : null}
                  {foodByDay[day.day]?.length ? (
                    <span className="flex items-start gap-1 text-ink">
                      <Utensils className="mt-0.5 h-3 w-3 shrink-0 text-accent" aria-hidden="true" />
                      Food picks: <strong>{foodByDay[day.day].join(" · ")}</strong>
                    </span>
                  ) : null}
                </div>
              ) : null}

              <ol className="relative space-y-2.5 pl-3 before:absolute before:bottom-3 before:left-0 before:top-3 before:w-px before:bg-accent/20">
                {day.items.map((item) => (
                  <ItemRow
                    key={item.id}
                    item={item}
                    dayNumber={day.day}
                    changed={changed.includes(item.id)}
                    onSaveTimes={(start, end) => saveTimes(item.id, start, end)}
                    onRemove={() => removeItem(item.id)}
                    onSwap={(index) => swapItem(item.id, index)}
                  />
                ))}
              </ol>

              {!day.items.length ? (
                <p className="mt-3 rounded-xl bg-white/45 p-3 text-xs text-muted ">
                  This day no longer has stops. Regenerate the plan or use a What-if to rebuild it.
                </p>
              ) : null}
            </div>
          ) : null}
          </div>
        </>
      )}
    </PlanSection>
  );
}
