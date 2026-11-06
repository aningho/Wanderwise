import { AlertTriangle, CheckCircle2 } from "lucide-react";

import type { ItineraryWarning } from "@/lib/itineraryValidation";
import { cn } from "@/lib/utils";

export function ItineraryChecks({ warnings }: { warnings: ItineraryWarning[] }) {
  if (!warnings.length) {
    return (
      <p className="rounded-2xl border border-emerald-200/60 bg-emerald-50/60 p-3 text-[10px] font-semibold text-emerald-800">
        <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
        Itinerary checks: no timing or opening-hour conflicts found.
      </p>
    );
  }

  return (
    <details className="rounded-2xl border border-amber-300/60 bg-amber-50/70 p-3" open>
      <summary className="cursor-pointer list-none text-[10px] font-bold uppercase tracking-wide text-amber-900 [&::-webkit-details-marker]:hidden">
        <AlertTriangle className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
        Itinerary checks found {warnings.length} item{warnings.length === 1 ? "" : "s"} to review
      </summary>
      <ul className="mt-2 space-y-1.5">
        {warnings.slice(0, 8).map((warning, index) => (
          <li
            key={`${warning.day}-${warning.itemId ?? "day"}-${index}`}
            className={cn(
              "text-[10px] leading-relaxed",
              warning.severity === "error" ? "text-rose-800" : "text-amber-900",
            )}
          >
            Day {warning.day}: {warning.message}
          </li>
        ))}
      </ul>
      <p className="mt-1.5 text-[9px] text-amber-800/80">
        Timings and opening hours can change. Confirm on the official site before you go.
      </p>
    </details>
  );
}
