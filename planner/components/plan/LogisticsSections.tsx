import {
  BedDouble,
  Bus,
  CalendarDays,
  MapPin,
  PlaneLanding,
  PlaneTakeoff,
  Utensils,
} from "lucide-react";

import { formatDate } from "@/lib/dates";
import { moneyLabel } from "@/lib/format";
import type { TripPlan } from "@/lib/schemas/plan";
import { CostBadge, PlanSection } from "@/components/plan/PlanSection";

export function TransportSection({ plan }: { plan: TripPlan }) {
  const legs = [
    {
      icon: PlaneTakeoff,
      label: "Getting there",
      leg: plan.transport.toDestination,
    },
    {
      icon: PlaneLanding,
      label: "Getting back",
      leg: plan.transport.fromDestination,
    },
  ];

  return (
    <PlanSection
      id="transport"
      title="Transport details"
      subtitle="Intercity legs and the local plan for each day."
      icon={Bus}
    >
      <div className="grid gap-2.5 sm:grid-cols-2">
        {legs.map(({ icon: Icon, label, leg }) => (
          <div key={label} className="rounded-2xl bg-white/45 p-3 dark:bg-white/[0.05]">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-muted">
              <Icon className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              {label}
            </p>
            <p className="mt-1 text-sm font-bold text-ink">{leg.mode}</p>
            <p className="text-[11px] text-muted">{leg.duration}</p>
            <p className="mt-1.5 flex items-center gap-1 text-xs font-semibold text-ink">
              {moneyLabel(leg.cost, true)}
              <CostBadge kind={leg.cost.kind} />
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">{leg.notes}</p>
          </div>
        ))}
      </div>

      <div className="mt-4">
        <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Local transport per day</p>
        <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
          {plan.transport.local.map((day) => (
            <div key={day.day} className="rounded-xl border border-white/55 p-2.5 text-[11px] dark:border-white/10">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-ink">Day {day.day} · {day.mode}</span>
                <span className="inline-flex items-center gap-1 text-muted">
                  {moneyLabel(day.cost, true)}
                  <CostBadge kind={day.cost.kind} />
                </span>
              </div>
              <p className="mt-0.5 text-muted">{day.notes}</p>
            </div>
          ))}
        </div>
      </div>
    </PlanSection>
  );
}

export function AccommodationSection({ plan }: { plan: TripPlan }) {
  return (
    <PlanSection
      id="stay"
      title="Where to stay"
      subtitle="Suggestions matched to your style and budget. Not live availability."
      icon={BedDouble}
    >
      <div className="grid gap-2.5 sm:grid-cols-3">
        {plan.accommodation.map((stay) => (
          <div key={stay.name} className="rounded-2xl bg-white/45 p-3 dark:bg-white/[0.05]">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-bold leading-snug text-ink">{stay.name}</h3>
              <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[9px] font-semibold text-accent dark:bg-accent/15">
                {stay.style}
              </span>
            </div>
            <p className="mt-0.5 flex items-center gap-1 text-[10px] text-muted">
              <MapPin className="h-3 w-3" aria-hidden="true" />
              {stay.area}
            </p>
            <p className="mt-1.5 flex items-center gap-1 text-xs font-semibold text-ink">
              {moneyLabel(stay.pricePerNight)}
              <span className="text-[10px] font-normal text-muted">/ night</span>
              <CostBadge kind={stay.pricePerNight.kind} />
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">{stay.why}</p>
          </div>
        ))}
      </div>
    </PlanSection>
  );
}

export function FoodSection({ plan }: { plan: TripPlan }) {
  return (
    <PlanSection
      id="food"
      title="Food plan"
      subtitle="Meal ideas, local dishes and honest dietary flags."
      icon={Utensils}
    >
      {plan.food.dietaryNotes.length ? (
        <ul className="mb-4 space-y-1.5 rounded-2xl border border-amber-300/50 bg-amber-50/60 p-3 dark:border-amber-400/20 dark:bg-amber-400/10">
          {plan.food.dietaryNotes.map((note) => (
            <li key={note} className="text-[11px] leading-relaxed text-amber-800 dark:text-amber-200">
              {note}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="hidden print:block">
        {plan.food.perDay.map((day) => (
          <div key={`print-food-${day.day}`} className="mb-3 print-break">
            <h3 className="text-xs font-bold text-ink">Day {day.day}</h3>
            <p className="text-[11px] text-muted">
              Breakfast: {day.breakfast} · Lunch: {day.lunch} · Dinner: {day.dinner} · Snacks: {day.snacks}
            </p>
            <p className="text-[10px] text-muted">
              Estimated {moneyLabel(day.mealCost, true)} per person. Flags: {day.flags.join(" · ")}.
            </p>
          </div>
        ))}
      </div>

      <div className="space-y-2 print:hidden">
        {plan.food.perDay.map((day, index) => (
          <details
            key={day.day}
            open={index === 0}
            className="group rounded-2xl border border-white/55 bg-white/40 p-3 dark:border-white/10 dark:bg-white/[0.04]"
          >
            <summary className="cursor-pointer list-none text-xs font-bold text-ink [&::-webkit-details-marker]:hidden">
              <span className="inline-flex items-center gap-2">
                <CalendarDays className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                Day {day.day} · {day.mustTry.slice(0, 2).join(" · ")}
                <span className="text-[10px] font-normal text-muted">({formatDate(plan.days[day.day - 1]?.date ?? null)})</span>
              </span>
            </summary>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {[
                ["Breakfast", day.breakfast],
                ["Lunch", day.lunch],
                ["Dinner", day.dinner],
                ["Snacks", day.snacks],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl bg-white/55 p-2.5 dark:bg-white/[0.05]">
                  <p className="text-[9px] font-bold uppercase tracking-wide text-muted">{label}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-ink">{value}</p>
                </div>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {day.mustTry.map((dish) => (
                <span key={dish} className="rounded-full bg-accent-soft/70 px-2 py-0.5 text-[10px] font-medium text-accent dark:bg-accent/15">
                  {dish}
                </span>
              ))}
              <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-semibold text-ink">
                {moneyLabel(day.mealCost, true)}
                <CostBadge kind={day.mealCost.kind} />
              </span>
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-muted">
              <span className="font-semibold text-ink">Flags:</span> {day.flags.join(" · ")}
            </p>
            <p className="mt-1 text-[10px] leading-relaxed text-muted">
              <span className="font-semibold text-ink">Backup:</span> {day.backup}
            </p>
          </details>
        ))}
      </div>
    </PlanSection>
  );
}
