"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Loader2, Plane, Sparkles, X } from "lucide-react";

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

  const progress = steps.length > 1 ? step / (steps.length - 1) : 1;

  return (
    <div
      data-lenis-prevent
      className="fixed inset-0 z-[80] grid place-items-center bg-ink/55 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="generation-title"
    >
      <div
        data-lenis-prevent
        className="w-full max-w-lg rounded-[28px] border-2 border-ink bg-card p-5 text-ink shadow-[8px_8px_0_var(--ink)] sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 border-ink bg-sun text-ink">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 id="generation-title" className="display text-2xl leading-none text-ink">
              Building your trip
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              Usually 20–60 seconds; free tiers can take a little longer. You can cancel
              without losing your inputs.
            </p>
          </div>
        </div>

        <div className="relative mt-5 h-14" aria-hidden="true">
          <svg viewBox="0 0 300 50" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
            <path
              d="M6 38 C 74 2, 166 48, 294 12"
              fill="none"
              stroke="#17211F"
              strokeWidth="2"
              strokeDasharray="3 7"
              strokeLinecap="round"
              opacity="0.5"
            />
          </svg>
          <span
            className="absolute top-0 -translate-x-1/2 text-ember transition-[left] duration-700 ease-out"
            style={{ left: `${8 + progress * 84}%` }}
          >
            <Plane className="h-5 w-5 rotate-45" strokeWidth={2.2} />
          </span>
        </div>

        <ol className="mt-4 space-y-2.5" aria-live="polite">
          {steps.map((label, index) => {
            const done = index < step;
            const active = index === step;
            return (
              <li key={label} className="flex items-center gap-3">
                <span
                  className={cn(
                    "grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 border-ink text-[11px] font-bold",
                    done
                      ? "bg-sun text-ink"
                      : active
                        ? "bg-coral text-ink"
                        : "bg-paper text-muted",
                  )}
                >
                  {done ? (
                    <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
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
                        ? "font-bold text-ink"
                        : "text-muted/70",
                  )}
                >
                  {label}
                </span>
              </li>
            );
          })}
        </ol>

        <div className="mt-5 flex items-center justify-between gap-3 border-t-2 border-ink/15 pt-4">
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
