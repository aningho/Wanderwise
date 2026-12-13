"use client";

import { useState } from "react";
import {
  ArrowRight,
  BedDouble,
  Bus,
  CalendarDays,
  Car,
  Clock,
  Coffee,
  Lightbulb,
  MapPin,
  Pencil,
  Save,
  Trash2,
  Utensils,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { formatDate } from "@/lib/dates";
import { moneyLabel } from "@/lib/format";
import { rebuildDayWithStoredMatrix } from "@/lib/routing/integrate";
import { planMatrixFrom } from "@/lib/routing/matrix";
import { estimateMinutesLabel } from "@/lib/routing/timeline";
import type { ItineraryItem, TripPlan } from "@/lib/schemas/plan";
import { cn } from "@/lib/utils";
import { CostBadge, PlanSection } from "@/components/plan/PlanSection";
import { IntercityLegBlock } from "@/components/transport/IntercityLegBlock";
import type { TransportMode } from "@/lib/transport/types";

const typeMeta: Record<
  Exclude<ItineraryItem["type"], "travel">,
  { label: string; icon: LucideIcon; className: string }
> = {
  attraction: {
    label: "Attraction",
    icon: MapPin,
    className: "border-2 border-ink bg-sun text-ink",
  },
  food: {
    label: "Food",
    icon: Utensils,
    className: "border-2 border-ink bg-[#ffd3bf] text-ink",
  },
  stay: {
    label: "Stay",
    icon: BedDouble,
    className: "border-2 border-ink bg-sky text-ink",
  },
  transport: {
    label: "Transport",
    icon: Bus,
    className: "border-2 border-ink bg-[#dcebcf] text-ink",
  },
  rest: {
    label: "Rest",
    icon: Coffee,
    className: "border-2 border-ink bg-paper text-ink",
  },
};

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

/** Small inline tags for Part 4. Same style as the existing "Day N" chip. */
function itemTags(item: ItineraryItem): string[] {
  const tags: string[] = [];
  const text = `${item.place} ${item.tip}`;
  if (/\boptional\b/i.test(item.tip ?? "") && /\bsunrise\b/i.test(text)) {
    tags.push("Optional");
  }
  if (/\brepeat visit\b|\brepeat\b/i.test(item.tip ?? "")) {
    tags.push("Repeat visit");
  }
  if (/\blocal dish stop\b/i.test(item.tip ?? "")) {
    tags.push("Local dish stop");
  }
  if (item.generic) {
    tags.push("Generic suggestion");
  }
  if (item.tier === "gem") tags.push("Lesser-known pick");
  if (item.tier === "anchor") tags.push("Popular pick");
  return tags;
}

function TravelRow({ item }: { item: ItineraryItem }) {
  const minutes = item.minutes ?? 0;
  const estimated = item.travelSource === "estimate";
  return (
    <li className="relative">
      <div className="ml-[80px] flex items-center gap-2">
        <span
          aria-hidden="true"
          className="h-6 w-0 border-l-2 border-dashed border-ink/35"
        />
        <div className="flex min-h-[36px] flex-1 items-center gap-1.5 rounded-full border border-ink/20 bg-travel px-2.5 py-1 text-[10px] font-semibold text-travel-foreground">
          <Car className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="tabular-nums">≈ {estimateMinutesLabel(minutes)} drive</span>
          {estimated ? (
            <span className="rounded-full border border-ink/20 bg-card px-1.5 py-0.5 text-[9px] font-semibold text-muted">
              estimate
            </span>
          ) : null}
        </div>
      </div>
    </li>
  );
}

function ItemRow({
  item,
  dayNumber,
  changed,
  backup,
  onSaveTimes,
  onRemove,
  onSwap,
  onUseBackup,
}: {
  item: ItineraryItem;
  dayNumber: number;
  changed: boolean;
  backup: { place: string; why: string } | null;
  onSaveTimes: (start: string, end: string) => void;
  onRemove: () => void;
  onSwap: (alternativeIndex: number) => void;
  onUseBackup: (name: string, why: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [start, setStart] = useState(item.startTime);
  const [end, setEnd] = useState(item.endTime);
  const meta = item.type === "travel" ? null : typeMeta[item.type];
  if (!meta) return <TravelRow item={item} />;
  const Icon = meta.icon;
  const tags = itemTags(item);

  function openEditor() {
    setStart(item.startTime);
    setEnd(item.endTime);
    setEditing((value) => !value);
  }

  return (
    <li
      id={`item-${item.id}`}
      className={cn(
        "relative rounded-2xl border-2 border-ink/20 bg-paper/60 p-3 transition",
        changed && "border-ember bg-sun/30 ring-2 ring-coral/30",
      )}
    >
      <div className="flex gap-3">
        <div className="w-[68px] shrink-0 text-right">
          <p className="text-[11px] font-bold tabular-nums text-ink">{item.startTime}</p>
          <p className="text-[10px] tabular-nums text-muted">{item.endTime}</p>
          <span className="mt-1 inline-block rounded-full border border-ink/20 bg-card px-1.5 py-0.5 text-[9px] font-semibold text-muted">
            Day {dayNumber}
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
                {item.source === "google_places" && item.reviewsCount ? (
                  <span className="ml-1.5 inline-flex align-middle">
                    <span className="rounded-full border border-ink/20 bg-card px-1.5 py-0.5 text-[9px] font-semibold text-muted">
                      Rated by {item.reviewsCount.toLocaleString("en-IN")} people
                    </span>
                  </span>
                ) : null}
                {tags.length ? (
                  <span className="ml-1.5 inline-flex flex-wrap gap-1 align-middle">
                    {tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-ink/20 bg-card px-1.5 py-0.5 text-[9px] font-semibold text-muted"
                      >
                        {tag}
                      </span>
                    ))}
                  </span>
                ) : null}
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

          {item.description ? (
            <p className="mt-1.5 text-xs leading-relaxed text-ink/80">{item.description}</p>
          ) : null}

          {item.tip ? (
            <p className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
              <Lightbulb className="mt-0.5 h-3 w-3 shrink-0 text-ink" aria-hidden="true" />
              {item.tip}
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
            <div className="mt-3 rounded-xl border-2 border-ink bg-card p-3">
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
                  className="inline-flex items-center gap-1 rounded-xl border border-border bg-accent-soft px-3 py-1.5 text-[10px] font-semibold text-ink transition hover:bg-accent-soft   "
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  Remove
                </button>
              </div>

              {item.alternatives.length || backup ? (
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
                    {backup ? (
                      <button
                        type="button"
                        onClick={() => {
                          onUseBackup(backup.place, backup.why);
                          setEditing(false);
                        }}
                        className="rounded-lg border border-border bg-white/60 px-2.5 py-1.5 text-left text-[11px] text-ink transition hover:border-accent/40 hover:bg-white   "
                      >
                        <span className="font-semibold">{backup.place}</span>
                        <span className="block text-[10px] text-muted">{backup.why}</span>
                      </button>
                    ) : null}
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
}: {
  plan: TripPlan;
  changed: string[];
  onPlanChange: (plan: TripPlan) => void;
}) {
  const [activeDay, setActiveDay] = useState(plan.days[0]?.day ?? 1);
  const day = plan.days.find((item) => item.day === activeDay) ?? plan.days[0];
  const previousDay = day ? plan.days.find((item) => item.day === day.day - 1) : undefined;
  const dayLeg =
    day?.city && previousDay?.city && previousDay.city !== day.city
      ? plan.intercityLegs?.find(
          (leg) => leg.from === previousDay.city && leg.to === day.city,
        ) ?? null
      : null;

  function chooseIntercity(from: string, to: string, mode: TransportMode) {
    if (!plan.intercityLegs) return;
    onPlanChange({
      ...plan,
      intercityLegs: plan.intercityLegs.map((leg) =>
        leg.from === from && leg.to === to ? { ...leg, chosenMode: mode } : leg,
      ),
    });
  }

  function updateDayItems(update: (items: ItineraryItem[]) => ItineraryItem[]) {
    if (!day) return;
    const next: TripPlan = {
      ...plan,
      days: plan.days.map((item) => {
        if (item.day !== day.day) return item;
        const rebuilt = rebuildDayWithStoredMatrix({
          day: { ...item, items: update(item.items) },
          matrix: plan.routing
            ? planMatrixFrom(plan.routing.matrix, plan.routing.source, plan.routing.timeFactor)
            : null,
          source: plan.routing?.source ?? "estimate",
        });
        return rebuilt;
      }),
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

  function applyPlanBackup(itemId: string, name: string, why: string) {
    updateDayItems((items) =>
      items.map((item) => {
        if (item.id !== itemId) return item;
        const backup = plan.placePool?.find((place) => place.name === name);
        const back = {
          place: item.place,
          why: "Switch back to the original option.",
          cost: item.cost,
        };
        return {
          ...item,
          place: name,
          tip: why,
          placeId: backup?.placeId,
          generic: false,
          lat: null,
          lng: null,
          alternatives: [back, ...item.alternatives].slice(0, 2),
        };
      }),
    );
  }

  function backupFor(item: ItineraryItem): { place: string; why: string } | null {
    if (item.type !== "attraction") return null;
    const backup = plan.placePool?.find(
      (place) =>
        place.placeId !== item.placeId &&
        !plan.days.some((planDay) =>
          planDay.items.some(
            (other) => other.type === "attraction" && other.placeId === place.placeId,
          ),
        ),
    );
    if (!backup) return null;
    return {
      place: backup.name,
      why: "A saved backup from this trip that you have not visited yet.",
    };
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
                  {printDay.items.map((printItem) =>
                    printItem.type === "travel" ? (
                      <li key={printItem.id} className="pl-4 text-xs text-ink">
                        ↳ Drive ≈ {estimateMinutesLabel(printItem.minutes ?? 0)}
                      </li>
                    ) : (
                      <li key={printItem.id} className="text-xs text-ink">
                        {printItem.startTime}–{printItem.endTime} · {printItem.place} ·{" "}
                        {moneyLabel(printItem.cost, true)} ({printItem.cost.kind})
                      </li>
                    ),
                  )}
                </ul>
              </div>
            ))}
          </div>

          <div className="print:hidden">
          <div
            role="tablist"
            aria-label="Itinerary days"
            className="no-scrollbar sticky top-24 z-20 -mx-1 flex gap-1.5 overflow-x-auto rounded-xl border-2 border-ink/10 bg-card/95 p-1 backdrop-blur"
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
                    "min-h-[44px] shrink-0 rounded-xl border-2 px-3 py-2 text-left text-[11px] font-semibold transition",
                    active
                      ? "border-ink bg-sun text-ink shadow-[2px_2px_0_var(--ink)]"
                      : "border-ink/20 bg-card text-muted hover:border-ink hover:text-ink",
                  )}
                >
                  <span className="block">Day {item.day}</span>
                  <span className={cn("block text-[9px] font-medium", active ? "text-ink/70" : "text-muted")}>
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
              {dayLeg ? (
                <div className="mb-3">
                  <IntercityLegBlock
                    leg={dayLeg}
                    value={dayLeg.chosenMode}
                    onChange={(mode) => chooseIntercity(dayLeg.from, dayLeg.to, mode)}
                  />
                </div>
              ) : null}
              {day.city ? (
                <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-accent">
                  <MapPin className="h-3 w-3" aria-hidden="true" />
                  {day.city}
                </p>
              ) : null}
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-ink">{day.title}</h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">{day.summary}</p>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {typeof day.dayTravelMinutes === "number" && day.dayTravelMinutes > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-ink/20 bg-travel px-2 py-1 text-[10px] font-semibold text-travel-foreground">
                      <Car className="h-3 w-3" aria-hidden="true" />
                      Driving today: ≈ {estimateMinutesLabel(day.dayTravelMinutes)}
                    </span>
                  ) : null}
                  <span className="inline-flex items-center gap-1 rounded-full border border-ink/20 bg-card px-2 py-1 text-[10px] text-muted">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {day.items.filter((item) => item.type !== "travel").length} stops
                  </span>
                </div>
              </div>

              <ol className="relative space-y-2.5 pl-3 before:absolute before:bottom-3 before:left-0 before:top-3 before:w-0.5 before:bg-ink/20">
                {day.items.map((item) => (
                  <ItemRow
                    key={item.id}
                    item={item}
                    dayNumber={day.day}
                    changed={changed.includes(item.id)}
                    backup={backupFor(item)}
                    onSaveTimes={(start, end) => saveTimes(item.id, start, end)}
                    onRemove={() => removeItem(item.id)}
                    onSwap={(index) => swapItem(item.id, index)}
                    onUseBackup={(name, why) => applyPlanBackup(item.id, name, why)}
                  />
                ))}
              </ol>

              {!day.items.length ? (
                <p className="mt-3 rounded-xl border border-ink/20 bg-paper p-3 text-xs text-muted">
                  This day no longer has stops. Regenerate the plan or use a What-if to rebuild it.
                </p>
              ) : null}
            </div>
          ) : null}
          </div>

          {plan.days.some((candidate) =>
            candidate.items.some((item) => item.source === "google_places"),
          ) ? (
            <p className="mt-4 text-[10px] leading-relaxed text-muted">
              <span translate="no">Google Maps</span> place data. Ratings and review counts are
              shown as returned by Google Places and can change.
            </p>
          ) : null}
          {plan.placesFallback && plan.placesFallback !== "none" ? (
            <p className="mt-1.5 text-[10px] leading-relaxed text-muted">
              {plan.placesFallback === "partial"
                ? "Some places were suggested by AI because Google Places did not return enough results."
                : "Google Places was unavailable for this trip, so these places were suggested by AI."}
            </p>
          ) : null}
          {plan.routing && plan.routing.source !== "estimate" ? (
            <p className="mt-1.5 text-[10px] leading-relaxed text-muted">
              Drive times estimated with OSRM and OpenStreetMap data (© OpenStreetMap contributors).
            </p>
          ) : null}
        </>
      )}
    </PlanSection>
  );
}
