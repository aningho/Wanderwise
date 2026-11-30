"use client";

import { motion, useReducedMotion } from "motion/react";
import { CloudSun, Sun } from "lucide-react";

const rows = [
  { time: "06:00", label: "Sunrise viewpoint" },
  { time: "10:30", label: "Old fort" },
  { time: "19:30", label: "Dinner by the lake" },
];

/**
 * Decorative "day in a plan" card that overlaps the hero illustration.
 *
 * This is an illustration, not data: it is `aria-hidden`, it never reads from
 * a trip, and it is clearly labelled "Sample, not real data" so nobody
 * mistakes 27°C for a live forecast.
 *
 * Loaded with next/dynamic and ssr:false from Hero, so this animation code is
 * not part of the hero's first paint.
 */
export function SamplePlanCard() {
  const reduced = useReducedMotion();

  return (
    <motion.div
      aria-hidden="true"
      initial={reduced ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduced ? 0 : 0.7, delay: reduced ? 0 : 0.8, ease: [0.22, 1, 0.36, 1] }}
      /* Only on the desktop two-column hero. On narrower screens the stack puts
         the illustration under the text, so an overlay would cover the artwork. */
      className="absolute -bottom-16 -left-10 hidden w-[13.5rem] lg:-left-20 lg:block"
    >
      <motion.div
        animate={reduced ? undefined : { y: [0, -6, 0] }}
        transition={reduced ? undefined : { duration: 8, repeat: Infinity, ease: "easeInOut", delay: 1.2 }}
        className="glass p-3.5"
      >
        <div className="flex items-center justify-between">
          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-primary">
            Sample plan
          </p>
          <Sun className="h-3.5 w-3.5 text-amber-500" strokeWidth={1.75} />
        </div>

        <p className="mt-1.5 text-sm font-extrabold text-ink">Day 2</p>

        <ol className="mt-2 space-y-1.5">
          {rows.map((row) => (
            <li key={row.time} className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary/70" />
              <span className="w-9 shrink-0 text-[10px] font-semibold tabular-nums text-muted">
                {row.time}
              </span>
              <span className="truncate text-[11px] font-medium text-ink">{row.label}</span>
            </li>
          ))}
        </ol>

        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-border/60 pt-2">
          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-muted">
            <CloudSun className="h-3 w-3 text-amber-500" strokeWidth={1.75} />
            27°C
          </span>
          <span className="text-[9px] font-semibold uppercase tracking-wide text-muted/80">
            Sample, not real data
          </span>
        </div>
      </motion.div>
    </motion.div>
  );
}
