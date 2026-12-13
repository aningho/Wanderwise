"use client";

import { Settings2, Sparkles } from "lucide-react";

import { usePlannerStore } from "@/store/planner";
import { SectionCard, TextArea, ToggleRow } from "@/components/ui/FormControls";
import { Chip } from "@/components/wander";

const DISCOVERY_OPTIONS = [
  { value: "famous", label: "Famous only" },
  { value: "balanced", label: "Balanced" },
  { value: "gems", label: "Hidden gems" },
] as const;

export function UniqueTripBox({ standalone = false }: { standalone?: boolean }) {
  const uniqueTrip = usePlannerStore((state) => state.request.uniqueTrip);
  const discoveryMode = usePlannerStore((state) => state.request.discoveryMode);
  const setField = usePlannerStore((state) => state.setField);

  return (
    <div
      id={standalone ? "unique-trip" : undefined}
      className={
        standalone
          ? "glass flex h-full w-full flex-col bg-sun/25 p-5"
          : "rounded-2xl border-2 border-ink bg-sun/25 p-4"
      }
    >
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border-2 border-ink bg-coral text-ink">
          <Sparkles className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <h3 className="text-sm font-extrabold text-ink">Want a truly unique trip?</h3>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
            Tell us anything — even something unusual! e.g. gym tours, hidden libraries,
            sports events...
          </p>
        </div>
      </div>
      <TextArea
        label="Your interests..."
        placeholder="e.g. a quiet library crawl, a local football match, a pottery class..."
        maxLength={500}
        value={uniqueTrip}
        onValueChange={(value) => setField("uniqueTrip", value)}
        className={standalone ? "mt-3 flex-1" : "mt-3"}
        grow={standalone}
        counterPosition={standalone ? "bottom" : "top"}
      />
      <div className="mt-3">
        <p className="field-label">How famous should it be?</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {DISCOVERY_OPTIONS.map((option) => (
            <Chip
              key={option.value}
              label={option.label}
              selected={(discoveryMode ?? "balanced") === option.value}
              onClick={() => setField("discoveryMode", option.value)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export function ExtraOptionsCard() {
  const request = usePlannerStore((state) => state.request);
  const extras = request.extras;
  const setExtras = usePlannerStore((state) => state.setExtras);
  const setField = usePlannerStore((state) => state.setField);

  const current = extras ?? {};

  return (
    <SectionCard
      id="extra-options"
      icon={Settings2}
      title="Extra Options"
      subtitle="Small preferences that make a big difference."
    >
      <div className="grid gap-2">
        <ToggleRow
          label="Trip with kids"
          description="Shorter hops, earlier dinners and child-friendly stops."
          checked={Boolean(current.withKids)}
          onChange={(checked) => setExtras({ withKids: checked })}
        />
        <ToggleRow
          label="Trip with seniors"
          description="Less walking, more seating and a gentler pace."
          checked={Boolean(current.withSeniors)}
          onChange={(checked) => setExtras({ withSeniors: checked })}
        />
        <ToggleRow
          label="Prefer offbeat locations"
          description="Quieter places over the headline attractions."
          checked={Boolean(current.offbeat)}
          onChange={(checked) => setExtras({ offbeat: checked })}
        />
        <ToggleRow
          label="Avoid crowded places"
          description="We'll suggest earlier starts and quieter alternatives."
          checked={Boolean(current.avoidCrowds)}
          onChange={(checked) => setExtras({ avoidCrowds: checked })}
        />
        <ToggleRow
          label="Eco-friendly travel"
          description="Trains, shared transport and lower-impact stays where possible."
          checked={Boolean(current.ecoFriendly)}
          onChange={(checked) => setExtras({ ecoFriendly: checked })}
        />
        <ToggleRow
          label="Budget-friendly tips only"
          description="Lean on free sights, local transport and cheap eats."
          checked={Boolean(current.budgetTipsOnly)}
          onChange={(checked) => setExtras({ budgetTipsOnly: checked })}
        />
        <ToggleRow
          label="Allow different arrival and departure city"
          description="Open-jaw flights can make a multi-city route cheaper."
          checked={request.allowDifferentArrivalDeparture !== false}
          onChange={(checked) => setField("allowDifferentArrivalDeparture", checked)}
        />
        <ToggleRow
          label="Best order for the stops"
          description="Turn off to keep the stop order exactly as you entered it."
          checked={request.bestOrder !== false}
          onChange={(checked) => setField("bestOrder", checked)}
        />
      </div>

      <UniqueTripBox />
    </SectionCard>
  );
}
