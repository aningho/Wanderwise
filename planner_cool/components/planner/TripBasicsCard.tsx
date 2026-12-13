"use client";

import { ArrowLeftRight, CalendarDays, MapPin, Route } from "lucide-react";

import { TRAVEL_TYPES } from "@/lib/constants";
import { addDays, daysBetween, parseDateOnly } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { usePlannerStore } from "@/store/planner";
import { ChipGroup, InlineWarning, SectionCard, TextInput } from "@/components/ui/FormControls";

export function TripBasicsCard() {
  const request = usePlannerStore((state) => state.request);
  const setField = usePlannerStore((state) => state.setField);

  const dateOrderInvalid =
    Boolean(request.startDate && request.endDate) &&
    Boolean(parseDateOnly(request.startDate)) &&
    Boolean(parseDateOnly(request.endDate)) &&
    (request.endDate as string) < (request.startDate as string);

  function handleStart(value: string) {
    setField("startDate", value || undefined);
    if (!value) return;
    if (request.endDate) {
      const total = daysBetween(value, request.endDate);
      if (total) setField("days", total);
    } else if (request.days) {
      setField("endDate", addDays(value, request.days - 1));
    }
  }

  function handleEnd(value: string) {
    setField("endDate", value || undefined);
    if (!value) return;
    if (request.startDate) {
      const total = daysBetween(request.startDate, value);
      if (total) setField("days", total);
    } else if (request.days) {
      setField("startDate", addDays(value, -(request.days - 1)));
    }
  }

  function handleDays(value: string) {
    if (value === "") {
      setField("days", undefined);
      return;
    }
    const next = Math.min(21, Math.max(1, Number(value) || 1));
    setField("days", next);
    if (request.startDate) {
      setField("endDate", addDays(request.startDate, next - 1));
    } else if (request.endDate) {
      setField("startDate", addDays(request.endDate, -(next - 1)));
    }
  }

  function swapPlaces() {
    setField("from", request.to ?? "");
    setField("to", request.from ?? "");
  }

  return (
    <SectionCard
      id="trip-basics"
      icon={Route}
      title="Trip Basics"
      subtitle="Tell us the basics of your trip"
    >
      {/*
        Stacked rather than side by side: inside a three-column card the two
        inputs were too narrow and the "(Optional) we'll suggest!" placeholder
        was cut off. A divider row carries the swap control between them.
      */}
      <div className="flex flex-col gap-1.5">
        <TextInput
          label="From"
          icon={MapPin}
          placeholder="Starting city"
          value={request.from}
          onValueChange={(value) => setField("from", value)}
          clearable
          maxLength={120}
          autoComplete="address-level2"
          className="min-w-0"
        />

        <div className="flex items-center gap-2">
          <span className="h-0.5 flex-1 bg-ink/15" aria-hidden="true" />
          <button
            type="button"
            onClick={swapPlaces}
            aria-label="Swap starting point and destination"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 border-ink bg-card text-ember shadow-[2px_2px_0_var(--ink)] transition hover:bg-sun active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <span className="h-0.5 flex-1 bg-ink/15" aria-hidden="true" />
        </div>

        <TextInput
          label="To"
          icon={MapPin}
          placeholder="A city or a country (optional)"
          value={request.to}
          onValueChange={(value) => setField("to", value)}
          clearable
          maxLength={120}
          className="min-w-0"
        />
        <p className="text-[10px] leading-relaxed text-muted">
          Tell us a country and we&apos;ll suggest the cities.
        </p>
        {request.stops?.length ? (
          <div className="rounded-xl border border-ink/15 bg-paper p-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[9px] font-bold uppercase tracking-wide text-muted">Stops</p>
              <button
                type="button"
                onClick={() => setField("stops", undefined)}
                className="text-[10px] font-semibold text-muted underline-offset-2 hover:text-ink hover:underline"
              >
                Clear
              </button>
            </div>
            <ul className="mt-1 flex flex-wrap gap-1">
              {request.stops.map((stop, index) => (
                <li key={`${stop.city}-${index}`} className="chip pointer-events-none text-[10px]">
                  {stop.city} · {stop.nights}N
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <TextInput
          label="Start date"
          icon={CalendarDays}
          type="date"
          value={request.startDate}
          onValueChange={handleStart}
        />
        <TextInput
          label="End date"
          icon={CalendarDays}
          type="date"
          value={request.endDate}
          onValueChange={handleEnd}
        />
        <TextInput
          label="No. of days"
          type="number"
          min={1}
          max={21}
          placeholder="e.g. 5"
          value={request.days ?? ""}
          onValueChange={handleDays}
          className="col-span-2"
        />
      </div>
      <p className="text-[10px] leading-relaxed text-muted">
        Give us two of the three and we&apos;ll fill in the third.
      </p>

      {dateOrderInvalid ? (
        <InlineWarning>
          Your end date is before the start date. We&apos;ll still save the form, but please
          check it before generating.
        </InlineWarning>
      ) : null}

      <ChipGroup
        label="Travel Type"
        options={TRAVEL_TYPES.map((value) => ({ value }))}
        selected={request.travelType ? [request.travelType] : []}
        onToggle={(value) => setField("travelType", value as (typeof TRAVEL_TYPES)[number])}
      />

      <div className={cn("mt-auto text-[10px] leading-relaxed text-muted")}>
        Not sure yet? Leave the destination blank and we&apos;ll suggest three options first.
      </div>
    </SectionCard>
  );
}
