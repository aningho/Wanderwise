"use client";

import { motion, useReducedMotion } from "motion/react";
import {
  Bookmark,
  Check,
  Copy,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Sunrise,
  Utensils,
  Wallet,
} from "lucide-react";

import { GlassCard, IconTile, Reveal, SectionHeading, StatusChip } from "@/components/wander";

/*
 * "Why WanderWise" bento grid.
 *
 * A 12-column grid on desktop: 7+5 on the first row, 4+4+4 on the second.
 * It collapses to 2 columns on tablet and 1 on mobile, so nothing is squeezed.
 * Every decorative visual is aria-hidden and purely illustrative; the card
 * text carries the meaning.
 */

function ItineraryVisual() {
  return (
    <div aria-hidden="true" className="mt-5 rounded-2xl border border-border/70 bg-white/50 p-3.5">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-ink">
          <Sunrise className="h-3.5 w-3.5 text-amber-500" strokeWidth={1.75} />
          Day 2 · slow start
        </span>
        <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-primary">
          Illustration
        </span>
      </div>

      <ol className="mt-3 space-y-0">
        {[
          { time: "06:00", label: "Sunrise viewpoint", last: false },
          { time: "10:30", label: "Old fort and market", last: false },
          { time: "19:30", label: "Dinner by the lake", last: true },
        ].map((row) => (
          <li key={row.time} className="relative flex gap-3 pb-3 last:pb-0">
            <span className="relative flex w-3 shrink-0 justify-center">
              <span className="mt-1 h-2.5 w-2.5 rounded-full border-2 border-primary bg-white" />
              {!row.last ? (
                <span className="absolute top-3.5 h-full w-px bg-primary/25" />
              ) : null}
            </span>
            <span className="-mt-0.5">
              <span className="block text-[10px] font-semibold tabular-nums text-muted">
                {row.time}
              </span>
              <span className="block text-xs font-semibold text-ink">{row.label}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function BudgetVisual() {
  return (
    <div aria-hidden="true" className="mt-5 rounded-2xl border border-border/70 bg-white/50 p-3.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold text-ink">Sample split</span>
        <StatusChip status="success">Within budget</StatusChip>
      </div>

      {/* Stacked bar, not a chart library: three segments of one soft track. */}
      <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-accent-soft">
        <span className="w-[46%] rounded-l-full bg-primary" />
        <span className="w-[28%] bg-accent-strong" />
        <span className="w-[16%] bg-sky-400" />
        <span className="flex-1 bg-violet-200" />
      </div>

      <ul className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted">
        <li className="flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-primary" /> Stay
        </li>
        <li className="flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-accent-strong" /> Travel
        </li>
        <li className="flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-sky-400" /> Food
        </li>
        <li className="flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-violet-200" /> Buffer
        </li>
      </ul>
    </div>
  );
}

function SafetyVisual() {
  const reduced = useReducedMotion();

  return (
    <div aria-hidden="true" className="relative mt-5 flex items-center gap-3">
      <span className="relative grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-accent-soft via-white to-sky-100 ring-1 ring-inset ring-white/70">
        {!reduced ? (
          <motion.span
            className="absolute inset-0 rounded-2xl border border-primary/40"
            animate={{ scale: [1, 1.35], opacity: [0.5, 0] }}
            transition={{ duration: 2.8, repeat: Infinity, ease: "easeOut" }}
          />
        ) : null}
        <ShieldCheck className="relative h-6 w-6 text-primary" strokeWidth={1.75} />
      </span>

      <ul className="flex min-w-0 flex-1 flex-col gap-1.5">
        <li className="flex items-center gap-1.5 rounded-lg bg-white/60 px-2 py-1 text-[10px] font-medium leading-tight text-ink">
          <ShieldAlert className="h-3 w-3 shrink-0 text-amber-500" strokeWidth={1.75} />
          Weather advisory checked
        </li>
        <li className="flex items-center gap-1.5 rounded-lg bg-white/60 px-2 py-1 text-[10px] font-medium leading-tight text-ink">
          <Sun className="h-3 w-3 shrink-0 text-amber-500" strokeWidth={1.75} />
          Local laws noted
        </li>
      </ul>
    </div>
  );
}

function FoodVisual() {
  return (
    <div aria-hidden="true" className="mt-5 rounded-2xl border border-border/70 bg-white/50 p-3.5">
      <div className="flex items-center gap-2">
        <Utensils className="h-3.5 w-3.5 text-primary" strokeWidth={1.75} />
        <span className="text-[11px] font-bold text-ink">Dietary filters</span>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {["Veg", "Jain", "Halal", "Vegan"].map((tag, index) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 rounded-full border border-border bg-white/70 px-2 py-0.5 text-[10px] font-semibold text-ink"
          >
            {index === 0 ? (
              <Check className="h-2.5 w-2.5 text-emerald-600" strokeWidth={2} />
            ) : null}
            {tag}
          </span>
        ))}
      </div>
    </div>
  );
}

function ShareVisual() {
  return (
    <div aria-hidden="true" className="mt-5 flex items-center gap-2">
      <span className="flex -space-x-2">
        {["A", "R", "M"].map((letter) => (
          <span
            key={letter}
            className="grid h-7 w-7 place-items-center rounded-full border-2 border-white bg-gradient-to-br from-primary to-accent-strong text-[10px] font-bold text-white"
          >
            {letter}
          </span>
        ))}
      </span>
      <span className="flex items-center gap-1 rounded-full border border-border bg-white/70 px-2 py-1 text-[10px] font-semibold text-muted">
        <Copy className="h-2.5 w-2.5" strokeWidth={1.75} />
        Copy
      </span>
      <span className="flex items-center gap-1 rounded-full border border-border bg-white/70 px-2 py-1 text-[10px] font-semibold text-muted">
        <Share2 className="h-2.5 w-2.5" strokeWidth={1.75} />
        Share
      </span>
    </div>
  );
}

export function FeatureBento() {
  return (
    <section className="mx-auto max-w-[1200px] px-4 py-20 sm:px-6" aria-labelledby="features-heading">
      <Reveal>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <SectionHeading
            eyebrow="Why WanderWise"
            headingId="features-heading"
            title="Less planning admin. More trip."
          />
          <p className="max-w-sm text-sm leading-relaxed text-muted">
            We show assumptions and sources instead of pretending every number is certain.
          </p>
        </div>
      </Reveal>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-12">
        {/* Row 1: 7 + 5 */}
        <Reveal className="sm:col-span-2 lg:col-span-7" y={20}>
          <GlassCard hover className="h-full p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <IconTile icon={Sunrise} />
              <div>
                <h3 className="text-base font-bold text-ink">Personalized Itinerary</h3>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  A plan shaped around your pace, interests and travel time.
                </p>
              </div>
            </div>
            <ItineraryVisual />
          </GlassCard>
        </Reveal>

        <Reveal className="sm:col-span-2 lg:col-span-5" y={20} index={1}>
          <GlassCard hover className="h-full p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <IconTile icon={Wallet} />
              <div>
                <h3 className="text-base font-bold text-ink">Smart Budgeting</h3>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Clear cost estimates, a reserve and honest over-budget warnings.
                </p>
              </div>
            </div>
            <BudgetVisual />
          </GlassCard>
        </Reveal>

        {/* Row 2: 4 + 4 + 4 */}
        <Reveal className="sm:col-span-1 lg:col-span-4" y={20} index={0}>
          <GlassCard hover className="h-full p-5">
            <div className="flex items-start gap-3">
              <IconTile icon={ShieldAlert} />
              <div>
                <h3 className="text-base font-bold text-ink">Travel Safety Alerts</h3>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Weather, advisories, local laws and emergency numbers in one place.
                </p>
              </div>
            </div>
            <SafetyVisual />
          </GlassCard>
        </Reveal>

        <Reveal className="sm:col-span-1 lg:col-span-4" y={20} index={1}>
          <GlassCard hover className="h-full p-5">
            <div className="flex items-start gap-3">
              <IconTile icon={Utensils} />
              <div>
                <h3 className="text-base font-bold text-ink">Food Recommendations</h3>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Local dishes with dietary flags and realistic meal costs.
                </p>
              </div>
            </div>
            <FoodVisual />
          </GlassCard>
        </Reveal>

        <Reveal className="sm:col-span-2 lg:col-span-4" y={20} index={2}>
          <GlassCard hover className="h-full p-5">
            <div className="flex items-start gap-3">
              <IconTile icon={Bookmark} />
              <div>
                <h3 className="text-base font-bold text-ink">Save &amp; Share</h3>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Keep trips on this device or sync them to your account, copy the plan or print
                  it as a PDF.
                </p>
              </div>
            </div>
            <ShareVisual />
          </GlassCard>
        </Reveal>
      </div>
    </section>
  );
}
