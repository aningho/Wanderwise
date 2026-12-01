"use client";

import { CalendarClock, IdCard, ShieldCheck } from "lucide-react";

import { NATIONALITIES, VISA_OPTIONS } from "@/lib/constants";
import { passportExpiryWarning } from "@/lib/dates";
import { usePlannerStore } from "@/store/planner";
import {
  InlineWarning,
  SectionCard,
  SelectInput,
  TextInput,
  YesNo,
} from "@/components/ui/FormControls";

export function DocumentsCard() {
  const documents = usePlannerStore((state) => state.request.documents);
  const startDate = usePlannerStore((state) => state.request.startDate);
  const setDocuments = usePlannerStore((state) => state.setDocuments);

  const current = documents ?? {};
  const expiryWarning = passportExpiryWarning(current.passportValidTill, startDate);

  return (
    <SectionCard
      id="documents"
      icon={IdCard}
      title="Travel Documents"
      subtitle="For visa and validity checks. Never your passport number."
    >
      <YesNo
        label="Passport holder"
        value={current.passportHolder}
        onChange={(value) => setDocuments({ passportHolder: value })}
      />

      <TextInput
        label="Passport valid till"
        icon={CalendarClock}
        type="date"
        value={current.passportValidTill}
        onValueChange={(value) => setDocuments({ passportValidTill: value || undefined })}
        hint="We only use the date to warn you about the six-month validity rule."
      />

      <SelectInput
        label="Visa required?"
        options={VISA_OPTIONS}
        value={current.visaRequired ?? "Not Sure"}
        onValueChange={(value) =>
          setDocuments({ visaRequired: value as (typeof VISA_OPTIONS)[number] })
        }
      />

      <SelectInput
        label="Nationality"
        options={NATIONALITIES}
        value={current.nationality ?? "India"}
        onValueChange={(value) =>
          setDocuments({ nationality: value as (typeof NATIONALITIES)[number] })
        }
      />

      {expiryWarning ? <InlineWarning>{expiryWarning}</InlineWarning> : null}

      <div className="flex items-start gap-2 rounded-xl border border-ink/15 bg-paper px-3 py-2 text-[11px] leading-relaxed text-muted">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ember" aria-hidden="true" />
        We never ask for your passport number, exact date of birth, sex or marital status.
      </div>
    </SectionCard>
  );
}
