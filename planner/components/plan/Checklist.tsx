"use client";

import { useState } from "react";
import { Briefcase, Check } from "lucide-react";

import { loadChecklist, saveChecklist } from "@/lib/storage";
import type { TripPlan } from "@/lib/schemas/plan";
import { PlanSection } from "@/components/plan/PlanSection";

export function Checklist({ plan }: { plan: TripPlan }) {
  const [checked, setChecked] = useState<Record<string, boolean>>(() =>
    loadChecklist(plan.id),
  );
  const items = plan.documents.checklist;
  const done = items.filter((_, index) => checked[`item-${index}`]).length;

  function toggle(index: number) {
    const key = `item-${index}`;
    const next = { ...checked, [key]: !checked[key] };
    setChecked(next);
    saveChecklist(plan.id, next);
  }

  return (
    <PlanSection
      id="documents"
      title="Documents & preparation"
      subtitle="Tick these off as you pack. Progress is saved in this browser."
      icon={Briefcase}
      action={
        <span className="inline-flex items-center gap-1 rounded-full bg-white/60 px-2.5 py-1 text-[10px] font-semibold text-muted dark:bg-white/10">
          <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          {done}/{items.length}
        </span>
      }
    >
      <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-white/60 dark:bg-white/10">
        <div
          className="h-full rounded-full bg-emerald-500 transition-all"
          style={{ width: `${items.length ? (done / items.length) * 100 : 0}%` }}
        />
      </div>
      <p className="sr-only" aria-live="polite">
        {done} of {items.length} preparation items complete.
      </p>

      <div className="grid gap-2 sm:grid-cols-2">
        {items.map((item, index) => {
          const key = `item-${index}`;
          const isChecked = Boolean(checked[key]);
          const inputId = `${plan.id}-checklist-${index}`;
          return (
            <label
              key={key}
              htmlFor={inputId}
              className="flex cursor-pointer items-start gap-2 rounded-xl border border-white/55 p-2.5 transition hover:bg-white/50 dark:border-white/10 dark:hover:bg-white/[0.06]"
            >
              <input
                id={inputId}
                type="checkbox"
                checked={isChecked}
                onChange={() => toggle(index)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[rgb(var(--accent))]"
              />
              <span>
                <span className={`block text-xs font-semibold ${isChecked ? "text-muted line-through" : "text-ink"}`}>
                  {item.item}
                  {item.required ? (
                    <span className="ml-1.5 rounded-full bg-accent-soft px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-accent dark:bg-accent/15">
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

      <p className="mt-3 rounded-xl bg-white/45 p-2.5 text-[10px] leading-relaxed text-muted dark:bg-white/[0.04]">
        <span className="font-semibold text-ink">Visa note:</span> {plan.documents.visaNotes}
      </p>
    </PlanSection>
  );
}
