"use client";

import { ArrowRight, Plane } from "lucide-react";

import type { TripPlan } from "@/lib/schemas/plan";

function durationLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} m`;
  return rest ? `${hours}h ${String(rest).padStart(2, "0")}m` : `${hours}h`;
}

export function CircuitOverview({ plan }: { plan: TripPlan }) {
  const circuit = plan.circuit;
  if (!circuit) return null;

  const home = plan.homeFlights?.outbound.from;
  const legs = plan.intercityLegs ?? [];

  return (
    <section
      aria-labelledby="route-overview"
      className="rounded-2xl border-2 border-ink/20 bg-travel px-3 py-3 text-travel-foreground"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p id="route-overview" className="text-[10px] font-bold uppercase tracking-wide">
          Route overview
        </p>
        {circuit.openJaw ? (
          <p className="text-[9px] font-semibold">Different arrival and departure city</p>
        ) : null}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
        {home ? (
          <>
            <span>{home}</span>
            <Plane className="h-3 w-3" aria-hidden="true" />
          </>
        ) : null}
        {circuit.cities.map((city, index) => {
          const previous = circuit.cities[index - 1];
          const leg = previous
            ? legs.find((item) => item.from === previous.name && item.to === city.name)
            : null;
          const option = leg?.options.find((item) => item.mode === leg.chosenMode) ?? leg?.options[0];
          return (
            <span key={city.name} className="inline-flex flex-wrap items-center gap-1.5">
              {index > 0 ? <ArrowRight className="h-3 w-3" aria-hidden="true" /> : null}
              {option ? (
                <span className="rounded-full border border-ink/20 bg-paper/60 px-1.5 py-0.5 text-[9px]">
                  {option.mode} · {durationLabel(option.durationMinutes)}
                </span>
              ) : null}
              <span>
                {city.name} <span className="font-normal opacity-80">({city.nights} nights)</span>
              </span>
            </span>
          );
        })}
        {home ? (
          <>
            <Plane className="h-3 w-3" aria-hidden="true" />
            <span>{home}</span>
          </>
        ) : null}
      </div>
    </section>
  );
}
