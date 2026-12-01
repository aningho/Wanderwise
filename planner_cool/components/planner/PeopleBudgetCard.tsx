"use client";

import {
  Bike,
  Bus,
  Car,
  CarTaxiFront,
  CircleHelp,
  Footprints,
  Plane,
  Smartphone,
  TrainFront,
  Users,
  Wallet,
} from "lucide-react";

import { LOCAL_TRANSPORT, TRAVEL_MODES } from "@/lib/constants";
import { formatINR } from "@/lib/budget";
import { usePlannerStore } from "@/store/planner";
import {
  ChipGroup,
  InlineWarning,
  NumberStepper,
  SectionCard,
  TextInput,
} from "@/components/ui/FormControls";
import { cn } from "@/lib/utils";

const travelModeIcons = {
  Flight: Plane,
  Train: TrainFront,
  Bus,
  Car,
  Others: CircleHelp,
  "No preference": CircleHelp,
} as const;

const localTransportIcons = {
  Walking: Footprints,
  "Public bus": Bus,
  "Auto/Taxi": CarTaxiFront,
  "Cab apps": Smartphone,
  "Rented bike/scooter": Bike,
  "Own vehicle": Car,
  "No preference": CircleHelp,
} as const;

export function PeopleBudgetCard() {
  const request = usePlannerStore((state) => state.request);
  const setField = usePlannerStore((state) => state.setField);
  const toggleArray = usePlannerStore((state) => state.toggleArray);

  const budgetBasis = request.budgetMode ?? "total";

  function handleBudget(value: string) {
    if (value === "") {
      setField("budget", undefined);
      return;
    }
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return;
    setField("budget", Math.max(0, Math.round(parsed)));
  }

  return (
    <SectionCard
      id="people-budget"
      icon={Users}
      title="People & Budget"
      subtitle="Who is going, and what should we aim for?"
    >
      <div className="grid grid-cols-[1fr_1.2fr] gap-2.5">
        <NumberStepper
          label="Number of people"
          value={request.people ?? 1}
          min={1}
          max={30}
          onChange={(value) => setField("people", value)}
        />
        <TextInput
          label="Budget (INR)"
          prefix="₹"
          type="number"
          min={0}
          placeholder="e.g. 10000"
          value={request.budget ?? ""}
          onValueChange={handleBudget}
          hint={
            request.budget
              ? `${formatINR(request.budget)} ${budgetBasis === "per_person" ? "per person" : "total"}`
              : "Leave blank if you'd like ideas at any price."
          }
        />
      </div>

      <div>
        <span className="field-label">Budget basis</span>
        <div
          role="group"
          aria-label="Budget basis"
          className="inline-flex w-full rounded-full border-2 border-ink bg-paper p-1"
        >
          {(
            [
              { value: "per_person", label: "Per person" },
              { value: "total", label: "Total" },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setField("budgetMode", option.value)}
              aria-pressed={budgetBasis === option.value}
              className={cn(
                "min-h-[36px] flex-1 rounded-full px-3 py-1.5 text-xs font-bold transition",
                budgetBasis === option.value
                  ? "border-2 border-ink bg-sun text-ink shadow-[2px_2px_0_var(--ink)]"
                  : "text-muted hover:text-ink",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {request.budget === 0 ? (
        <InlineWarning>
          A budget of ₹0 makes every plan look over budget. Leave it blank or enter a positive
          amount for useful suggestions.
        </InlineWarning>
      ) : null}

      <ChipGroup
        label="Travel Mode"
        hint="Preferred intercity transport. Pick as many as you like."
        options={TRAVEL_MODES.map((value) => ({ value, icon: travelModeIcons[value] }))}
        selected={request.travelModes ?? []}
        onToggle={(value) => toggleArray("travelModes", value)}
      />

      <ChipGroup
        label="Local transport preference"
        hint="How would you like to get around each day?"
        options={LOCAL_TRANSPORT.map((value) => ({ value, icon: localTransportIcons[value] }))}
        selected={request.localTransport ?? []}
        onToggle={(value) => toggleArray("localTransport", value)}
      />

      <div className="mt-auto flex items-center gap-2 rounded-xl border border-ink/15 bg-paper px-3 py-2 text-[11px] text-muted">
        <Wallet className="h-3.5 w-3.5 shrink-0 text-ember" aria-hidden="true" />
        No preference is fine. We&apos;ll use the most sensible option for the route.
      </div>
    </SectionCard>
  );
}
