"use client";

import { Bus, Car, ExternalLink, Plane, Ship, TrainFront } from "lucide-react";

import { formatInrAmount } from "@/lib/currency/rates";
import type { IntercityLeg, TransportMode, TransportOption } from "@/lib/transport/types";

const MODE_ICON = {
  train: TrainFront,
  coach: Bus,
  flight: Plane,
  drive: Car,
  ferry: Ship,
} as const;

const MODE_LABEL: Record<TransportMode, string> = {
  train: "Train",
  coach: "Coach",
  flight: "Flight",
  drive: "Drive",
  ferry: "Ferry",
};

function durationLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} m`;
  return rest ? `${hours}h ${String(rest).padStart(2, "0")}m` : `${hours}h`;
}

function fareLabel(option: TransportOption): string {
  if (option.fareStatus === "found" && option.fare) {
    return formatInrAmount(option.fare.minInr);
  }
  if (option.fareStatus === "estimate" && option.fare) {
    return `≈ ${formatInrAmount(option.fare.minInr)} to ${formatInrAmount(option.fare.maxInr)} (estimate)`;
  }
  return "Fare NA";
}

export function IntercityLegBlock({
  leg,
  value,
  onChange,
}: {
  leg: IntercityLeg;
  value?: TransportMode;
  onChange?: (mode: TransportMode) => void;
}) {
  const selected =
    leg.options.find((option) => option.mode === (value ?? leg.chosenMode)) ??
    leg.options[0] ??
    null;
  if (!selected) return null;

  const Icon = MODE_ICON[selected.mode];
  const hasTransitous = leg.options.some((option) => option.source === "transitous");
  const links = selected.links;

  return (
    <div className="rounded-2xl border border-ink/20 bg-travel px-3 py-2.5 text-travel-foreground">
      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        <span>
          {MODE_LABEL[selected.mode]} · {durationLabel(selected.durationMinutes)} ·{" "}
          {fareLabel(selected)}
        </span>
        {selected.fareStatus === "estimate" ? (
          <span className="rounded-full border border-ink/20 bg-paper/60 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide">
            Estimate
          </span>
        ) : null}
        {selected.source === "transitous" ? (
          <span className="rounded-full border border-ink/20 bg-paper/60 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide">
            Live schedule
          </span>
        ) : null}
      </div>

      {leg.options.length > 1 ? (
        <fieldset className="mt-2">
          <legend className="sr-only">Choose a transport option</legend>
          <div className="space-y-1">
            {leg.options.map((option) => {
              const OptionIcon = MODE_ICON[option.mode];
              return (
                <label
                  key={option.mode}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-[10px] transition hover:bg-paper/40"
                >
                  <input
                    type="radio"
                    name={`${leg.from}-${leg.to}-intercity`}
                    checked={(value ?? leg.chosenMode) === option.mode}
                    onChange={() => onChange?.(option.mode)}
                    className="h-3.5 w-3.5 accent-[var(--travel-foreground)]"
                  />
                  <OptionIcon className="h-3 w-3" aria-hidden="true" />
                  <span className="font-semibold">{MODE_LABEL[option.mode]}</span>
                  <span>{durationLabel(option.durationMinutes)}</span>
                  <span className="truncate">{fareLabel(option)}</span>
                  {option.transfers ? (
                    <span className="text-[9px] opacity-80">
                      {option.transfers} transfer{option.transfers === 1 ? "" : "s"}
                    </span>
                  ) : null}
                </label>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-semibold">
        <a
          href={links.rome2rio}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-0.5 underline decoration-1 underline-offset-2"
        >
          Compare on Rome2Rio
          <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
        </a>
        <a
          href={links.googleMaps}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-0.5 underline decoration-1 underline-offset-2"
        >
          Open in Google Maps
          <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
        </a>
        {links.flights ? (
          <a
            href={links.flights}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 underline decoration-1 underline-offset-2"
          >
            Search flights
            <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
          </a>
        ) : null}
        {(links.operator ?? []).map((href) => (
          <a
            key={href}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 underline decoration-1 underline-offset-2"
          >
            Operator site
            <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
          </a>
        ))}
      </div>

      <p className="mt-1.5 text-[9px] leading-relaxed opacity-80">
        Fares are estimates. Check the live price before booking.
        {selected.operators?.length ? ` Operators seen: ${selected.operators.join(", ")}.` : ""}
      </p>

      {hasTransitous ? (
        <p className="mt-1 text-[9px] leading-relaxed opacity-80">
          Live schedule data from{" "}
          <a
            href="https://transitous.org/sources/"
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-1 underline-offset-2"
          >
            Transitous
          </a>
          .
        </p>
      ) : null}
    </div>
  );
}
