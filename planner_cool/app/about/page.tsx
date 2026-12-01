import type { Metadata } from "next";
import Link from "next/link";
import {
  HeartHandshake,
  Lightbulb,
  LockKeyhole,
  Map,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

import { APP_NAME } from "@/lib/appName";
import { ButtonLink, GlassCard, IconTile, Reveal } from "@/components/wander";
import { Sticker } from "@/components/motion/Sticker";
import { Compass } from "@/components/illustrations/Compass";
import { Stamp } from "@/components/illustrations/Stamp";

export const metadata: Metadata = {
  title: `About · ${APP_NAME}`,
  description:
    "How WanderWise turns a short form into a realistic, safety-aware travel plan — and the limits of AI travel advice.",
};

const principles = [
  {
    icon: Sparkles,
    title: "AI where it helps",
    text: "The planner uses Google Gemini with Tavily live search for current prices, opening hours, weather and advisories. Both API keys stay on the server.",
  },
  {
    icon: Map,
    title: "A plan you can follow",
    text: "Days are built around travel time, meals and rest — not a list of every attraction in the city.",
  },
  {
    icon: ShieldCheck,
    title: "Honest limits",
    text: "Costs are marked verified or estimate. Allergy safety is never promised. Safety advice includes dates and sources.",
  },
  {
    icon: LockKeyhole,
    title: "Privacy by default",
    text: "Guests keep trips on this device; signed-in users save them to their account behind row-level security. We never ask for a passport number, exact date of birth, sex or marital status.",
  },
  {
    icon: HeartHandshake,
    title: "No booking pressure",
    text: "WanderWise only provides search links. It never books, takes payment or stores payment details.",
  },
  {
    icon: Lightbulb,
    title: "Built to be understood",
    text: "The code is intentionally simple: readable components, typed schemas and comments where the logic is not obvious.",
  },
];

const steps = [
  "Tell us as much or as little as you like. One field is enough.",
  "If you have no destination, we compare three places on cost, travel time, weather and fit.",
  "Pick one and we build a day-by-day plan with transport, food, budget, safety and backups.",
  "Edit activities, ask a what-if, save the trip and print or copy it.",
];

export default function AboutPage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <header className="relative overflow-hidden pb-4">
        <div className="pointer-events-none absolute -right-4 top-0 w-28 rotate-6 opacity-30 sm:w-40">
          <Compass className="h-auto w-full" />
        </div>
        <p className="eyebrow">About WanderWise</p>
        <h1 className="display display-h1 mt-4 max-w-5xl text-ink">
          A calmer way to plan a trip
        </h1>
        <p className="mt-6 max-w-2xl text-base leading-relaxed text-muted">
          WanderWise is a learning project that turns a short form into a realistic travel plan.
          It asks only what matters, makes sensible assumptions when fields are empty, and shows
          those assumptions instead of hiding them.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Sticker rotate={-3} tone="sun">
            Pack light
          </Sticker>
          <Sticker rotate={3} tone="sky">
            Sources over certainty
          </Sticker>
        </div>
      </header>

      <div className="mt-10 grid items-start gap-4 sm:grid-cols-2">
        {principles.map(({ icon: Icon, title, text }, index) => (
          <Reveal key={title} index={index} y={12} className={index % 2 === 1 ? "lg:mt-10" : ""}>
            <GlassCard soft className="h-full p-5">
              <div className="flex items-start justify-between gap-3">
                <IconTile icon={Icon} size="sm" />
                <span
                  aria-hidden="true"
                  className="font-display text-2xl leading-none text-ink/60"
                >
                  0{index + 1}
                </span>
              </div>
              <h2 className="mt-3 text-base font-extrabold text-ink">{title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
            </GlassCard>
          </Reveal>
        ))}
      </div>

      <section
        aria-labelledby="about-how-heading"
        className="relative mt-14 overflow-hidden rounded-[32px] border-2 border-ink bg-card p-6 shadow-[6px_6px_0_var(--ink)] sm:p-9"
      >
        <div className="pointer-events-none absolute -right-6 -top-8 hidden w-28 rotate-12 opacity-20 sm:block">
          <Stamp className="h-auto w-full" />
        </div>
        <p className="eyebrow">How it works</p>
        <h2 id="about-how-heading" className="display display-h2 mt-3 text-ink">
          Four steps, no spreadsheets
        </h2>

        <ol className="relative mt-8 space-y-6 border-l-2 border-dashed border-ember/50 pl-8">
          {steps.map((step, index) => (
            <li key={step} className="relative">
              <span className="absolute -left-[3.05rem] top-0 grid h-8 w-8 place-items-center rounded-full border-2 border-ink bg-sun text-[11px] font-bold text-ink">
                {index + 1}
              </span>
              <p className="max-w-2xl text-sm leading-relaxed text-ink sm:text-base">{step}</p>
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-6 flex flex-wrap gap-2">
        <ButtonLink href="/planner" size="sm">
          Plan a trip
        </ButtonLink>
        <ButtonLink href="/safety" variant="secondary" size="sm">
          Safety resources
        </ButtonLink>
      </div>

      <section
        aria-labelledby="about-limits-heading"
        className="on-dark mt-10 rounded-[28px] border-2 border-ink bg-ink p-6 text-paper shadow-[6px_6px_0_var(--coral)] sm:p-8"
      >
        <h2
          id="about-limits-heading"
          className="text-xs font-bold uppercase tracking-[0.18em] text-sun"
        >
          The limits
        </h2>
        <p className="mt-3 max-w-3xl text-base leading-relaxed text-paper sm:text-lg">
          WanderWise is not a travel agency or a safety authority. Verify prices, opening hours,
          entry rules and local advice before booking.
        </p>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-paper/70">
          The hero illustration is a custom placeholder and is safe to replace.{" "}
          <Link href="/planner" className="font-semibold text-sun underline underline-offset-4">
            Start a plan
          </Link>
          .
        </p>
      </section>
    </main>
  );
}
