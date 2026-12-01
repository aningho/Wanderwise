"use client";

import { Briefcase, Check } from "lucide-react";

import type { TripPlan } from "@/lib/schemas/plan";
import { PlanSection } from "@/components/plan/PlanSection";

export function Checklist({
  plan,
  checklist,
  onChange,
  savedLabel,
}: {
  plan: TripPlan;
  checklist: Record<string, boolean>;
  onChange: (next: Record<string, boolean>) => void;
  savedLabel: string;
}) {
  const items = plan.documents.checklist;
  const done = items.filter((_, index) => checklist[`item-${index}`]).length;

  function toggle(index: number) {
    const key = `item-${index}`;
    onChange({ ...checklist, [key]: !checklist[key] });
  }

  return (
    <PlanSection
      id="documents"
      title="Documents & preparation"
      subtitle={`Tick these off as you pack. Progress is saved to ${savedLabel}.`}
      icon={Briefcase}
      action={
        <span className="inline-flex items-center gap-1 rounded-full border-2 border-ink bg-sun px-2.5 py-1 text-[10px] font-bold text-ink">
          <Check className="h-3 w-3 text-ink" aria-hidden="true" />
          {done}/{items.length}
        </span>
      }
    >
      <div className="mb-3 h-2.5 overflow-hidden rounded-full border-2 border-ink bg-paper">
        <div
          className="h-full rounded-full bg-coral transition-all"
          style={{ width: `${items.length ? (done / items.length) * 100 : 0}%` }}
        />
      </div>
      <p className="sr-only" aria-live="polite">
        {done} of {items.length} preparation items complete.
      </p>

      <div className="grid gap-2 sm:grid-cols-2">
        {items.map((item, index) => {
          const key = `item-${index}`;
          const isChecked = Boolean(checklist[key]);
          const inputId = `${plan.id}-checklist-${index}`;
          return (
            <label
              key={key}
              htmlFor={inputId}
              className="flex cursor-pointer items-start gap-2 rounded-xl border-2 border-ink/20 bg-card p-2.5 transition hover:border-ink hover:bg-sun/20"
            >
              <input
                id={inputId}
                type="checkbox"
                checked={isChecked}
                onChange={() => toggle(index)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[rgb(var(--primary))]"
              />
              <span>
                <span className={`block text-xs font-semibold ${isChecked ? "text-muted line-through" : "text-ink"}`}>
                  {item.item}
                  {item.required ? (
                    <span className="ml-1.5 rounded-full border border-ink/30 bg-sun px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-ink">
                      required
                    </span>
                  ) : null}
                </span>
                <span className="mt-0.5 block text-[10px] leading-relaxed text-muted">{item.note}</span>
              </span>
            </label>
          );
        })}
      </div>

      <p className="mt-3 rounded-xl border border-ink/15 bg-paper p-2.5 text-[10px] leading-relaxed text-muted">
        <span className="font-semibold text-ink">Visa note:</span> {plan.documents.visaNotes}
      </p>
    </PlanSection>
  );
}
