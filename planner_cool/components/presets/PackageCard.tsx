"use client";

import Link from "next/link";
import { ArrowRight, Check, SlidersHorizontal } from "lucide-react";

import { formatInrAmount } from "@/lib/currency/rates";
import type { TravelPackage } from "@/lib/presets/packages";
import { defaultConfigForPackage, presetPlannerHref } from "@/lib/presets/url";
import { cn } from "@/lib/utils";

const TONE_CLASS: Record<TravelPackage["tone"], string> = {
  coral: "bg-gradient-to-br from-coral/70 via-sun/50 to-paper",
  sun: "bg-gradient-to-br from-sun/80 via-coral/35 to-paper",
  lagoon: "bg-gradient-to-br from-lagoon/25 via-sky/55 to-paper",
  sky: "bg-gradient-to-br from-sky/80 via-paper to-sun/35",
  ember: "bg-gradient-to-br from-ember/25 via-coral/30 to-paper",
};

export function PackageCard({
  pkg,
  onCustomise,
  className,
}: {
  pkg: TravelPackage;
  onCustomise: (pkg: TravelPackage) => void;
  className?: string;
}) {
  const stops = pkg.stops.length;
  const href = presetPlannerHref(pkg, defaultConfigForPackage(pkg));

  return (
    <article className={cn("glass flex h-full flex-col overflow-hidden", className)}>
      <div className={cn("relative border-b-2 border-ink/15 p-4", TONE_CLASS[pkg.tone])}>
        <span className="sticker sticker-paper absolute right-3 top-3 text-[9px] uppercase">
          {pkg.scope === "domestic" ? "In India" : "Abroad"}
        </span>
        <h3 className="display pr-16 text-2xl leading-none text-ink">{pkg.name}</h3>
        <p className="mt-1.5 text-[11px] leading-relaxed text-ink/80">{pkg.tagline}</p>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex flex-wrap items-end gap-x-2 gap-y-1">
          <p className="text-sm font-bold text-ink">
            Starting from {formatInrAmount(pkg.startingBudgetInr)}
          </p>
          <span className="text-[11px] text-muted">per person</span>
          <span className="rounded-full border border-ink/25 bg-paper px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-muted">
            Indicative
          </span>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="chip pointer-events-none text-[10px]">
            {pkg.baseDays} days · {stops} {stops === 1 ? "stop" : "stops"}
          </span>
          {pkg.tags.slice(0, 3).map((tag) => (
            <span key={tag} className="chip pointer-events-none text-[10px] capitalize">
              {tag}
            </span>
          ))}
        </div>

        <ul className="mt-3 space-y-1.5">
          {pkg.highlights.map((highlight) => (
            <li key={highlight} className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
              <Check className="mt-0.5 h-3 w-3 shrink-0 text-ember" aria-hidden="true" />
              {highlight}
            </li>
          ))}
        </ul>

        <div className="mt-4 flex flex-wrap items-center gap-1.5 pt-3">
          <button
            type="button"
            onClick={() => onCustomise(pkg)}
            className="btn-secondary px-3 py-2 text-[11px]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            Customise
          </button>
          <Link href={href} className="btn-primary px-3 py-2 text-[11px]">
            Plan this trip
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
