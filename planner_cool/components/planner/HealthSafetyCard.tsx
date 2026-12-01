"use client";

import { HeartPulse } from "lucide-react";

import {
  AGE_GROUPS,
  DIETARY_RESTRICTIONS,
  MEDICAL_CONDITIONS,
} from "@/lib/constants";
import { usePlannerStore } from "@/store/planner";
import {
  ChipGroup,
  SectionCard,
  SelectInput,
  TextInput,
  YesNo,
} from "@/components/ui/FormControls";

export function HealthSafetyCard() {
  const health = usePlannerStore((state) => state.request.health);
  const setHealth = usePlannerStore((state) => state.setHealth);
  const toggleArray = usePlannerStore((state) => state.toggleArray);

  const current = health ?? {};

  return (
    <SectionCard
      id="health-safety"
      icon={HeartPulse}
      title="Health & Safety"
      subtitle="All optional. We only ask what changes the plan."
    >
      <TextInput
        label="Allergies"
        placeholder="e.g. peanuts, dairy"
        maxLength={200}
        value={current.allergies}
        onValueChange={(value) => setHealth({ allergies: value })}
        hint="We'll remind you to ask about cross-contamination — never claim a place is allergy-safe."
      />

      <SelectInput
        label="Dietary restrictions"
        options={DIETARY_RESTRICTIONS}
        value={current.dietaryRestrictions ?? "Any"}
        onValueChange={(value) =>
          setHealth({ dietaryRestrictions: value as (typeof DIETARY_RESTRICTIONS)[number] })
        }
      />

      <SelectInput
        label="Medical conditions"
        options={MEDICAL_CONDITIONS}
        value={current.medicalConditions?.[0] ?? "None"}
        onValueChange={(value) =>
          setHealth({ medicalConditions: [value as (typeof MEDICAL_CONDITIONS)[number]] })
        }
      />

      <ChipGroup
        label="Age groups"
        hint="Select all that apply."
        options={AGE_GROUPS.map((value) => ({ value }))}
        selected={current.ageGroups ?? []}
        onToggle={(value) => toggleArray("ageGroups", value)}
      />

      <div className="grid grid-cols-2 gap-3">
        <YesNo
          label="Swimming ability"
          value={current.swimmingAbility}
          onChange={(value) => setHealth({ swimmingAbility: value })}
        />
        <YesNo
          label="Travel insurance"
          value={current.travelInsurance}
          onChange={(value) => setHealth({ travelInsurance: value })}
        />
      </div>
    </SectionCard>
  );
}
