"use client";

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
import type { LucideIcon } from "lucide-react";

import { StackCards } from "@/components/motion/StackCards";
import { Sticker } from "@/components/motion/Sticker";
import { StatusChip } from "@/components/wander";
import { Plane } from "@/components/illustrations/Plane";
import { Suitcase } from "@/components/illustrations/Suitcase";
import { Sun as SunIllustration } from "@/components/illustrations/Sun";
import { cn } from "@/lib/utils";

function ItineraryVisual() {
  return (
    <div aria-hidden="true" className="rounded-2xl border-2 border-ink bg-card p-4 text-ink shadow-[4px_4px_0_var(--ink)]">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold">
          <Sunrise className="h-3.5 w-3.5 text-ember" strokeWidth={2} />
          Day 2 · slow start
        </span>
        <span className="rounded-full border border-ink/30 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-muted">
          Illustration
        </span>
      </div>

      <ol className="mt-3 space-y-0">
        {[
          { time: "06:00", label: "Sunrise viewpoint", last: false },
          { time: "10:30", label: "Old fort and market", last: false },
          { time: "19:30", label: "Dinner by the lake", last: true },
        ].map((row) => (
          <li key={row.time} data-pop className="relative flex gap-3 pb-3 last:pb-0">
            <span className="relative flex w-3 shrink-0 justify-center">
              <span className="mt-1 h-2.5 w-2.5 rounded-full border-2 border-ink bg-sun" />
              {!row.last ? (
                <span className="absolute top-3.5 h-full w-0.5 bg-ink/20" />
              ) : null}
            </span>
            <span className="-mt-0.5">
              <span className="block text-[10px] font-semibold tabular-nums text-muted">
                {row.time}
              </span>
              <span className="block text-xs font-bold text-ink">{row.label}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function BudgetVisual() {
  return (
    <div aria-hidden="true" className="rounded-2xl border-2 border-ink bg-card p-4 text-ink shadow-[4px_4px_0_var(--ink)]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold">Sample split</span>
        <StatusChip status="success">Within budget</StatusChip>
      </div>

      <div className="mt-3 flex h-3 overflow-hidden rounded-full border-2 border-ink bg-paper">
        <span data-grow className="w-[46%] bg-coral" />
        <span data-grow className="w-[28%] bg-sun" />
        <span data-grow className="w-[16%] bg-lagoon" />
        <span data-grow className="flex-1 bg-sky" />
      </div>

      <ul className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted">
        <li className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-coral" /> Stay
        </li>
        <li className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-sun" /> Travel
        </li>
        <li className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-lagoon" /> Food
        </li>
        <li className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-sky" /> Buffer
        </li>
      </ul>
      <p className="mt-2 text-[9px] font-semibold uppercase tracking-wide text-muted">
        Sample, not real data
      </p>
    </div>
  );
}

function SafetyVisual() {
  return (
    <div aria-hidden="true" className="rounded-2xl border-2 border-ink bg-card p-4 text-ink shadow-[4px_4px_0_var(--ink)]">
      <div className="flex items-center gap-2">
        <span className="grid h-10 w-10 place-items-center rounded-full border-2 border-ink bg-sun">
          <ShieldCheck className="h-5 w-5" strokeWidth={2} />
        </span>
        <div>
          <p className="text-[11px] font-bold">Checks before you go</p>
          <p className="text-[9px] font-semibold uppercase tracking-wide text-muted">
            Illustration
          </p>
        </div>
      </div>
      <ul className="mt-3 flex flex-col gap-1.5">
        <li
          data-stamp-in
          className="flex items-center gap-1.5 rounded-lg border border-ink/20 bg-paper px-2 py-1.5 text-[10px] font-semibold"
        >
          <ShieldAlert className="h-3 w-3 shrink-0 text-ember" strokeWidth={2} />
          Weather advisory checked
        </li>
        <li
          data-stamp-in
          className="flex items-center gap-1.5 rounded-lg border border-ink/20 bg-paper px-2 py-1.5 text-[10px] font-semibold"
        >
          <Sun className="h-3 w-3 shrink-0 text-ember" strokeWidth={2} />
          Local laws noted
        </li>
      </ul>
    </div>
  );
}

function FoodVisual() {
  return (
    <div aria-hidden="true" className="rounded-2xl border-2 border-ink bg-card p-4 text-ink shadow-[4px_4px_0_var(--ink)]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Utensils className="h-3.5 w-3.5 text-ember" strokeWidth={2} />
          <span className="text-[11px] font-bold">Dietary filters</span>
        </div>
        <span className="rounded-full border border-ink/30 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-muted">
          Illustration
        </span>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {["Veg", "Jain", "Halal", "Vegan"].map((tag, index) => (
          <span
            key={tag}
            data-pop
            className="inline-flex items-center gap-1 rounded-full border-2 border-ink bg-paper px-2.5 py-1 text-[10px] font-bold"
          >
            {index === 0 ? <Check className="h-2.5 w-2.5 text-success" strokeWidth={3} /> : null}
            {tag}
          </span>
        ))}
      </div>
      <p className="mt-2 text-[9px] text-muted">
        Dietary flags are guidance — always confirm with the kitchen.
      </p>
    </div>
  );
}

function ShareVisual() {
  return (
    <div aria-hidden="true" className="rounded-2xl border-2 border-ink bg-card p-4 text-ink shadow-[4px_4px_0_var(--ink)]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold">Copy, share, keep</span>
        <span className="rounded-full border border-ink/30 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-muted">
          Illustration
        </span>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <span className="flex -space-x-2">
          {["A", "R", "M"].map((letter) => (
            <span
              key={letter}
              className="grid h-8 w-8 place-items-center rounded-full border-2 border-ink bg-sun text-[10px] font-bold"
            >
              {letter}
            </span>
          ))}
        </span>
        <span data-pop className="inline-flex items-center gap-1 rounded-full border-2 border-ink bg-paper px-2.5 py-1 text-[10px] font-bold">
          <Copy className="h-2.5 w-2.5" strokeWidth={2} />
          Copy
        </span>
        <span data-pop className="inline-flex items-center gap-1 rounded-full border-2 border-ink bg-paper px-2.5 py-1 text-[10px] font-bold">
          <Share2 className="h-2.5 w-2.5" strokeWidth={2} />
          Share
        </span>
      </div>
      <p className="mt-2 text-[9px] text-muted">
        Sample interface. The avatar letters are decorative.
      </p>
    </div>
  );
}

type Feature = {
  title: string;
  text: string;
  icon: LucideIcon;
  visual: React.ReactNode;
  illustration: React.ReactNode;
  className: string;
  textClass: string;
  bodyClass: string;
  numberClass: string;
};

const FEATURES: Feature[] = [
  {
    title: "Personalized Itinerary",
    text: "A plan shaped around your pace, interests and travel time.",
    icon: Sunrise,
    visual: <ItineraryVisual />,
    illustration: <SunIllustration className="h-auto w-full" />,
    className: "bg-coral",
    textClass: "text-ink",
    bodyClass: "text-ink",
    numberClass: "text-ink/70",
  },
  {
    title: "Smart Budgeting",
    text: "Clear cost estimates, a reserve and honest over-budget warnings.",
    icon: Wallet,
    visual: <BudgetVisual />,
    illustration: <Plane className="h-auto w-full" />,
    className: "bg-sky",
    textClass: "text-ink",
    bodyClass: "text-ink",
    numberClass: "text-ink/70",
  },
  {
    title: "Travel Safety Alerts",
    text: "Weather, advisories, local laws and emergency numbers in one place.",
    icon: ShieldAlert,
    visual: <SafetyVisual />,
    illustration: <Suitcase className="h-auto w-full" />,
    className: "bg-sun",
    textClass: "text-ink",
    bodyClass: "text-ink",
    numberClass: "text-ink/70",
  },
  {
    title: "Food Recommendations",
    text: "Local dishes with dietary flags and realistic meal costs.",
    icon: Utensils,
    visual: <FoodVisual />,
    illustration: <Plane className="h-auto w-full -rotate-12" />,
    className: "bg-paper",
    textClass: "text-ink",
    bodyClass: "text-ink",
    numberClass: "text-ink/70",
  },
  {
    title: "Save & Share",
    text: "Keep trips on this device or sync them to your account, copy the plan or print it as a PDF.",
    icon: Bookmark,
    visual: <ShareVisual />,
    illustration: <Suitcase className="h-auto w-full rotate-6" />,
    className: "bg-ink",
    textClass: "text-paper",
    bodyClass: "text-paper/85",
    numberClass: "text-paper/50",
  },
];

export function StackedFeatures() {
  return (
    <section
      aria-labelledby="features-heading"
      className="section-shell relative pb-20 pt-24 sm:pb-28 sm:pt-32"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">The WanderWise kit</p>
          <h2 id="features-heading" className="display display-h2 mt-3 text-ink">
            Five things, one trip.
          </h2>
        </div>
        <Sticker rotate={-3} tone="sky" className="mb-2">
          All in one plan
        </Sticker>
      </div>

      <StackCards className="mt-10">
        {FEATURES.map((feature, index) => {
          const Icon = feature.icon;
          return (
            <article
              key={feature.title}
              data-stack-card
              className={cn(
                "stack-card relative mb-5 overflow-hidden rounded-[32px] border-2 border-ink shadow-[8px_8px_0_var(--ink)] last:mb-0 lg:mb-[9vh]",
                feature.className,
              )}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-6 -top-8 w-36 opacity-20 sm:w-48 lg:right-8 lg:top-8 lg:w-32"
              >
                {feature.illustration}
              </div>

              <div className="relative grid gap-6 p-6 sm:p-8 lg:min-h-[min(560px,calc(100svh-9rem))] lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-10 lg:p-10">
                <div>
                  <span
                    aria-hidden="true"
                    className={cn("display block text-[clamp(3.2rem,7vw,6rem)] leading-none", feature.numberClass)}
                  >
                    0{index + 1}
                  </span>

                  <div className="mt-4 flex items-center gap-3">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full border-2 border-ink bg-card text-ink">
                      <Icon className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
                    </span>
                    <h3 className={cn("display display-h3", feature.textClass)}>
                      {feature.title}
                    </h3>
                  </div>
                  <p className={cn("mt-3 max-w-md text-sm leading-relaxed sm:text-base", feature.bodyClass)}>
                    {feature.text}
                  </p>

                  <div className="mt-5 flex flex-wrap gap-2">
                    <Sticker rotate={index % 2 === 0 ? -4 : 3} tone={index === 4 ? "coral" : "paper"} className="text-[10px]">
                      {["Pack light", "Estimate-aware", "Read the fine print", "Chai stop", "Window seat?"][index]}
                    </Sticker>
                  </div>
                </div>

                <div className="relative w-full max-w-[26rem] lg:ml-auto">{feature.visual}</div>
              </div>
            </article>
          );
        })}
      </StackCards>
    </section>
  );
}
