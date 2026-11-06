"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Sparkles, Wand2, X } from "lucide-react";

import { runWhatIf } from "@/lib/client/api";
import type { TripPlan } from "@/lib/schemas/plan";
import type { DailyWeather } from "@/lib/schemas/weather";
import { cn, errorMessage } from "@/lib/utils";
import { PlanSection } from "@/components/plan/PlanSection";
import { TextArea } from "@/components/ui/FormControls";

const QUICK_CHANGES = [
  "Reduce budget by ₹5,000",
  "Add 1 day",
  "Switch to train",
  "It rains on Day 2",
  "One traveller can't walk far",
];

export function WhatIfPanel({
  plan,
  onUpdated,
  weatherByDate = {},
}: {
  plan: TripPlan;
  onUpdated: (plan: TripPlan, changed: string[], notes: string) => void;
  weatherByDate?: Record<string, DailyWeather>;
}) {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notes, setNotes] = useState("");
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      controllerRef.current?.abort();
    };
  }, []);

  async function submit(change: string) {
    const clean = change.trim();
    if (!clean || loading) return;

    setLoading(true);
    setError("");
    setNotes("");
    const controller = new AbortController();
    controllerRef.current = controller;

    const weatherFacts = /rain|weather|sunrise|heat|storm|monsoon/i.test(clean)
      ? Object.values(weatherByDate)
          .slice(0, 3)
          .map(
            (day) =>
              `${day.date}: ${day.summary}, rain ${day.rainChance ?? "NA"}%, sunrise ${day.sunrise ?? "NA"}, sunset ${day.sunset ?? "NA"}`,
          )
          .join("; ")
      : "";
    const effectiveChange = [clean, weatherFacts ? `Weather facts: ${weatherFacts}.` : ""]
      .filter(Boolean)
      .join(" ")
      .slice(0, 300);

    try {
      const response = await runWhatIf({ plan, change: effectiveChange }, controller.signal);
      onUpdated(response.plan, response.changed, response.notes);
      setNotes(response.notes);
      setText("");
    } catch (caught) {
      if (controller.signal.aborted) setError("What-if cancelled.");
      else setError(errorMessage(caught));
    } finally {
      setLoading(false);
      controllerRef.current = null;
    }
  }

  function cancel() {
    controllerRef.current?.abort();
    setLoading(false);
  }

  return (
    <PlanSection
      id="whatif"
      title="What-if planner"
      subtitle="Make one change at a time. Only affected parts should move."
      icon={Wand2}
      className="no-print"
      action={
        loading ? (
          <button type="button" onClick={cancel} className="btn-secondary px-2.5 py-1.5 text-[10px]">
            <X className="h-3 w-3" aria-hidden="true" />
            Cancel
          </button>
        ) : null
      }
    >
      <div className="flex flex-wrap gap-1.5">
        {QUICK_CHANGES.map((change) => (
          <button
            key={change}
            type="button"
            onClick={() => submit(change)}
            disabled={loading}
            className={cn("chip text-[10px] disabled:opacity-50")}
          >
            {change}
          </button>
        ))}
      </div>

      <form
        className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          void submit(text);
        }}
      >
        <TextArea
          label="Or describe your own change"
          placeholder="e.g. make Day 3 slower, add a cooking class, swap the museum for a market..."
          maxLength={300}
          value={text}
          onValueChange={setText}
          className="flex-1"
          rows={2}
        />
        <button type="submit" disabled={loading || !text.trim()} className="btn-primary shrink-0 text-xs">
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          )}
          {loading ? "Updating…" : "Apply change"}
        </button>
      </form>

      {error ? (
        <p role="alert" className="mt-2 rounded-xl bg-rose-50/80 p-2.5 text-[11px] text-rose-800">
          {error}
        </p>
      ) : null}
      {notes ? (
        <p aria-live="polite" className="mt-2 rounded-xl bg-emerald-50/80 p-2.5 text-[11px] leading-relaxed text-emerald-800">
          {notes}
        </p>
      ) : null}
    </PlanSection>
  );
}
