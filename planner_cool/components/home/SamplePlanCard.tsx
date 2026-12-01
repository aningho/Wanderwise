import { CloudSun, Sun } from "lucide-react";

const rows = [
  { time: "06:00", label: "Sunrise viewpoint" },
  { time: "10:30", label: "Old fort" },
  { time: "19:30", label: "Dinner by the lake" },
];

/**
 * Decorative "day in a plan" card. This is an illustration, not data: it is
 * aria-hidden, never reads from a trip, and is clearly labelled "Sample, not
 * real data" so nobody mistakes 27°C for a live forecast.
 */
export function SamplePlanCard() {
  return (
    <div
      aria-hidden="true"
      className="w-[13.5rem] rounded-2xl border-2 border-ink bg-card p-3.5 shadow-[4px_4px_0_var(--ink)] motion-safe:animate-bob"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-ember">Sample plan</p>
        <Sun className="h-3.5 w-3.5 text-ember" strokeWidth={2} />
      </div>

      <p className="mt-1.5 text-sm font-extrabold text-ink">Day 2</p>

      <ol className="mt-2 space-y-1.5">
        {rows.map((row) => (
          <li key={row.time} className="flex items-center gap-2">
            <span className="h-2 w-2 shrink-0 rounded-full border border-ink bg-sun" />
            <span className="w-9 shrink-0 text-[10px] font-semibold tabular-nums text-muted">
              {row.time}
            </span>
            <span className="truncate text-[11px] font-medium text-ink">{row.label}</span>
          </li>
        ))}
      </ol>

      <div className="mt-2.5 flex items-center justify-between gap-2 border-t-2 border-ink/15 pt-2">
        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-muted">
          <CloudSun className="h-3 w-3 text-ember" strokeWidth={2} />
          27°C
        </span>
        <span className="text-[9px] font-semibold uppercase tracking-wide text-muted">
          Sample, not real data
        </span>
      </div>
    </div>
  );
}
