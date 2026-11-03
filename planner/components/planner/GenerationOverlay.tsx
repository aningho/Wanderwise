"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Loader2, Sparkles, X } from "lucide-react";

import { GENERATION_STEPS } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function GenerationOverlay({
  open,
  onCancel,
  steps = GENERATION_STEPS,
}: {
  open: boolean;
  onCancel: () => void;
  steps?: readonly string[];
}) {
  if (!open) return null;
  return <OverlayPanel onCancel={onCancel} steps={steps} />;
}

function OverlayPanel({
  onCancel,
  steps,
}: {
  onCancel: () => void;
  steps: readonly string[];
}) {
  const [step, setStep] = useState(0);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setStep((current) => Math.min(current + 1, steps.length - 1));
    }, 4500);

    return () => window.clearInterval(timer);
  }, [steps.length]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    cancelRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onCancel();
    }
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-[80] grid place-items-center bg-ink/35 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="generation-title"
    >
      <div className="glass w-full max-w-lg p-6">
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-accent text-white shadow-lg shadow-accent/30">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 id="generation-title" className="text-lg font-extrabold tracking-tight text-ink">
              Building your trip
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Usually 20–60 seconds; free tiers can take a little longer. You can cancel
              without losing your inputs.
            </p>
          </div>
        </div>

        <ol className="mt-6 space-y-3" aria-live="polite">
          {steps.map((label, index) => {
            const done = index < step;
            const active = index === step;
            return (
              <li key={label} className="flex items-center gap-3">
                <span
                  className={cn(
                    "grid h-7 w-7 shrink-0 place-items-center rounded-full border text-[11px]",
                    done
                      ? "border-emerald-300 bg-emerald-100 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300"
                      : active
                        ? "border-accent/30 bg-accent text-white"
                        : "border-white/60 bg-white/40 text-muted dark:border-white/10 dark:bg-white/5",
                  )}
                >
                  {done ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : active ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    index + 1
                  )}
                </span>
                <span
                  className={cn(
                    "text-sm",
                    done
                      ? "text-muted line-through decoration-muted/40"
                      : active
                        ? "font-semibold text-ink"
                        : "text-muted/70",
                  )}
                >
                  {label}
                </span>
              </li>
            );
          })}
        </ol>

        <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-white/50 dark:bg-white/10">
          <div
            className="h-full rounded-full bg-accent transition-all duration-700"
            style={{ width: `${((step + 1) / steps.length) * 100}%` }}
          />
        </div>

        <div className="mt-5 flex items-center justify-between gap-3">
          <p className="text-[11px] text-muted" role="status">
            Step {step + 1} of {steps.length}: {steps[step]}
          </p>
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className="btn-secondary px-3 py-2 text-xs"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
