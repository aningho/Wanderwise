"use client";

import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  CalendarDays,
  MapPin,
  Plus,
  Route,
  Trash2,
} from "lucide-react";

import { TRAVEL_TYPES } from "@/lib/constants";
import { addDays, daysBetween, parseDateOnly } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { usePlannerStore } from "@/store/planner";
import type { TripStop } from "@/lib/schemas/tripRequest";
import {
  ChipGroup,
  InlineWarning,
  SectionCard,
  TextInput,
  ToggleRow,
} from "@/components/ui/FormControls";

function StopBuilder() {
  const request = usePlannerStore((state) => state.request);
  const setField = usePlannerStore((state) => state.setField);
  const stops = request.stops ?? [];
  const countries = new Set(stops.map((stop) => stop.country?.trim()).filter(Boolean));
  const filled = stops.filter((stop) => stop.city.trim());
  const duplicateAdjacent = stops.some(
    (stop, index) =>
      index > 0 &&
      stop.city.trim() &&
      stop.city.trim().toLowerCase() === stops[index - 1].city.trim().toLowerCase(),
  );
  const totalNights = stops.reduce((sum, stop) => sum + (stop.nights ?? 0), 0);
  const tooManyNights = Boolean(request.days && totalNights > request.days);
  const tooFewDays =
    Boolean(request.days && filled.length >= 2) &&
    (request.days as number) < filled.length * 1.5;

  function update(next: TripStop[]) {
    setField("stops", next);
  }

  function patch(index: number, patchValue: Partial<TripStop>) {
    update(stops.map((stop, stopIndex) => (stopIndex === index ? { ...stop, ...patchValue } : stop)));
  }

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= stops.length) return;
    const next = [...stops];
    [next[index], next[target]] = [next[target], next[index]];
    update(next);
  }

  return (
    <div className="rounded-2xl border border-accent/20 bg-accent-soft/40 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-accent">Your stops</p>
          <p className="mt-0.5 text-[10px] leading-relaxed text-muted">
            Add as many cities or countries as you like. Leave nights blank and we&apos;ll split
            your days sensibly.
          </p>
        </div>
        <span className="text-[10px] font-semibold text-muted">{stops.length}/6</span>
      </div>

      <div className="mt-2 space-y-2">
        {stops.map((stop, index) => (
          <div key={index} className="rounded-xl border border-border bg-white/55 p-2">
            <div className="grid gap-1.5 sm:grid-cols-[1.4fr_1fr_72px_auto] sm:items-end">
              <TextInput
                label={`Stop ${index + 1}`}
                icon={MapPin}
                value={stop.city}
                onValueChange={(value) => patch(index, { city: value })}
                placeholder="City or place"
                maxLength={120}
              />
              <TextInput
                label="Country"
                value={stop.country}
                onValueChange={(value) => patch(index, { country: value })}
                placeholder="Optional"
                maxLength={120}
              />
              <TextInput
                label="Nights"
                type="number"
                min={0}
                max={21}
                value={stop.nights ?? ""}
                onValueChange={(value) =>
                  patch(index, {
                    nights: value === "" ? undefined : Math.min(21, Math.max(0, Number(value) || 0)),
                  })
                }
                placeholder="—"
              />
              <div className="flex items-center gap-1 pb-1">
                <button
                  type="button"
                  onClick={() => move(index, -1)}
                  disabled={index === 0}
                  aria-label={`Move ${stop.city || "stop"} up`}
                  className="grid h-8 w-8 place-items-center rounded-lg border border-border bg-white/70 text-muted hover:text-ink disabled:opacity-30"
                >
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => move(index, 1)}
                  disabled={index === stops.length - 1}
                  aria-label={`Move ${stop.city || "stop"} down`}
                  className="grid h-8 w-8 place-items-center rounded-lg border border-border bg-white/70 text-muted hover:text-ink disabled:opacity-30"
                >
                  <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => update(stops.filter((_, stopIndex) => stopIndex !== index))}
                  aria-label={`Remove ${stop.city || "stop"}`}
                  className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-rose-50 hover:text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={() => update([...stops, { city: "", country: "", nights: undefined }])}
        disabled={stops.length >= 6}
        className="mt-2 inline-flex items-center gap-1 rounded-xl border border-accent/30 bg-white/60 px-2.5 py-1.5 text-[10px] font-semibold text-accent disabled:opacity-40"
      >
        <Plus className="h-3 w-3" aria-hidden="true" />
        Add stop
      </button>

      <div className="mt-2">
        <ToggleRow
          label="Let WanderWise choose the best order"
          description="Reduces backtracking between stops."
          checked={request.autoOrderStops !== false}
          onChange={(checked) => setField("autoOrderStops", checked)}
        />
      </div>

      {countries.size > 1 ? (
        <p className="mt-2 rounded-xl bg-white/55 px-2.5 py-2 text-[10px] leading-relaxed text-muted">
          Multiple countries selected — visa, passport validity and currency checks will be included.
        </p>
      ) : null}
      {stops.length > 0 && stops.length < 2 ? (
        <InlineWarning>Add at least two stops for a Multi-City trip.</InlineWarning>
      ) : null}
      {duplicateAdjacent ? <InlineWarning>Adjacent stops must be different.</InlineWarning> : null}
      {tooManyNights ? (
        <InlineWarning>Total nights cannot be more than the total days.</InlineWarning>
      ) : null}
      {tooFewDays ? (
        <InlineWarning>
          This is a lot for {request.days} days. We&apos;ll keep it light and skip some sights.
        </InlineWarning>
      ) : null}
    </div>
  );
}

export function TripBasicsCard() {
  const request = usePlannerStore((state) => state.request);
  const setField = usePlannerStore((state) => state.setField);

  const isMultiCity = request.travelType === "Multi-City";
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

  function chooseTravelType(value: string) {
    setField("travelType", value as (typeof TRAVEL_TYPES)[number]);
    if (value === "Multi-City" && !request.stops?.length) {
      setField("stops", [
        { city: "", country: "", nights: undefined },
        { city: "", country: "", nights: undefined },
      ]);
    }
  }

  function swapPlaces() {
    setField("from", request.to ?? "");
    setField("to", request.from ?? "");
  }

  return (
    <SectionCard icon={Route} title="Trip Basics" subtitle="Tell us the basics of your trip">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <TextInput
          label="From"
          icon={MapPin}
          placeholder="Starting city"
          value={request.from}
          onValueChange={(value) => setField("from", value)}
          clearable
          maxLength={120}
          autoComplete="address-level2"
          className="min-w-0 flex-1"
        />
        {!isMultiCity ? (
          <>
            <button
              type="button"
              onClick={swapPlaces}
              aria-label="Swap starting point and destination"
              className="grid h-9 w-9 shrink-0 place-items-center self-end rounded-full border border-border bg-white/60 text-accent transition hover:bg-white hover:shadow-sm sm:mb-0.5"
            >
              <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <TextInput
              label="To"
              icon={MapPin}
              placeholder="(Optional) we'll suggest!"
              value={request.to}
              onValueChange={(value) => setField("to", value)}
              clearable
              maxLength={120}
              className="min-w-0 flex-1"
            />
          </>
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
          Your end date is before the start date. We&apos;ll still save the form, but please check
          it before generating.
        </InlineWarning>
      ) : null}

      <ChipGroup
        label="Travel Type"
        options={TRAVEL_TYPES.map((value) => ({ value }))}
        selected={request.travelType ? [request.travelType] : []}
        onToggle={chooseTravelType}
      />

      {isMultiCity ? <StopBuilder /> : null}

      <div className={cn("mt-auto text-[10px] leading-relaxed text-muted")}>
        Not sure yet? Leave the destination blank and we&apos;ll suggest three options first.
      </div>
    </SectionCard>
  );
}
