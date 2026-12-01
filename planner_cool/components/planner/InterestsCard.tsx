"use client";

import { useState } from "react";
import { BedDouble, Palette, Plus, Sparkles } from "lucide-react";

import {
  ACCOMMODATION,
  ADVENTURE_LEVELS,
  FOOD_PREFERENCES,
  INTERESTS,
  MAX_INTERESTS,
  MORE_INTERESTS,
  PACES,
} from "@/lib/constants";
import { usePlannerStore } from "@/store/planner";
import {
  ChipGroup,
  RangeControl,
  SectionCard,
  SelectInput,
  TextArea,
} from "@/components/ui/FormControls";
import { Modal } from "@/components/ui/Modal";

export function InterestsCard() {
  const request = usePlannerStore((state) => state.request);
  const setField = usePlannerStore((state) => state.setField);
  const toggleArray = usePlannerStore((state) => state.toggleArray);
  const [moreOpen, setMoreOpen] = useState(false);

  const interests = request.interests ?? [];
  const selectedExtras = interests.filter((interest) =>
    (MORE_INTERESTS as readonly string[]).includes(interest),
  );
  const baseOptions = [
    ...INTERESTS.map((value) => ({ value })),
    ...selectedExtras.map((value) => ({ value })),
  ];

  function toggleInterest(value: string) {
    return toggleArray("interests", value, MAX_INTERESTS);
  }

  return (
    <SectionCard
      id="interests"
      icon={Palette}
      title="Interests & Preferences"
      subtitle="The more you tell us, the more personal it gets."
    >
      <div>
        <ChipGroup
          label="Interests"
          hint="Choose up to 5. Open More for architecture, wildlife, nightlife and more."
          options={baseOptions}
          selected={interests}
          onToggle={toggleInterest}
          max={MAX_INTERESTS}
        />
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className="chip border-dashed border-ember/60 bg-transparent text-ember hover:bg-accent-soft/60"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          More interests
          {selectedExtras.length ? ` (${selectedExtras.length})` : ""}
        </button>
      </div>

      <RangeControl
        label="Travel pace"
        options={PACES}
        value={request.pace ?? "Balanced"}
        onChange={(value) => setField("pace", value as (typeof PACES)[number])}
      />

      <RangeControl
        label="Adventure level"
        options={ADVENTURE_LEVELS}
        value={request.adventure ?? "Balanced"}
        onChange={(value) => setField("adventure", value as (typeof ADVENTURE_LEVELS)[number])}
      />

      <ChipGroup
        label="Accommodation"
        hint="Multi-select is allowed. Pick Any if you want us to choose."
        options={ACCOMMODATION.map((value) => ({ value, icon: BedDouble }))}
        selected={request.accommodation ?? []}
        onToggle={(value) => toggleArray("accommodation", value)}
      />

      <SelectInput
        label="Food preference"
        options={FOOD_PREFERENCES}
        value={request.foodPreference ?? "No preference"}
        onValueChange={(value) =>
          setField("foodPreference", value as (typeof FOOD_PREFERENCES)[number])
        }
      />

      <TextArea
        label="Special interests (optional)"
        placeholder="e.g. scuba diving, opera, gaming..."
        maxLength={500}
        value={request.specialInterests}
        onValueChange={(value) => setField("specialInterests", value)}
        hint="Anything specific you'd love to do? This goes straight to the planner."
      />

      <div className="flex items-center gap-2 rounded-xl border-2 border-ink bg-sun/60 px-3 py-2 text-[11px] font-semibold text-ink">
        <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {interests.length} of {MAX_INTERESTS} interests selected
      </div>

      <Modal
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="More interests"
        description={`Choose up to ${MAX_INTERESTS} interests in total. This keeps the plan focused.`}
      >
        <ChipGroup
          options={MORE_INTERESTS.map((value) => ({ value }))}
          selected={interests}
          onToggle={toggleInterest}
          max={MAX_INTERESTS}
        />
        <div className="mt-5 flex justify-end">
          <button type="button" className="btn-primary" onClick={() => setMoreOpen(false)}>
            Done
          </button>
        </div>
      </Modal>
    </SectionCard>
  );
}
