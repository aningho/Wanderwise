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
import { ButtonLink, GlassCard, IconTile, PageHeader, Reveal } from "@/components/wander";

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
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <PageHeader
        icon={Sparkles}
        eyebrow="About WanderWise"
        title="A calmer way to plan a trip"
        description="WanderWise is a learning project that turns a short form into a realistic travel plan. It asks only what matters, makes sensible assumptions when fields are empty, and shows those assumptions instead of hiding them."
      />

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {principles.map(({ icon: Icon, title, text }, index) => (
          <Reveal key={title} index={index} y={12}>
            <GlassCard soft hover className="h-full p-4">
              <IconTile icon={Icon} size="sm" />
              <h2 className="mt-2.5 text-sm font-bold text-ink">{title}</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted">{text}</p>
            </GlassCard>
          </Reveal>
        ))}
      </div>

      <GlassCard className="mt-4 p-6" as="section">
        <h2 className="text-lg font-extrabold text-ink">How it works</h2>
        <ol className="mt-3 space-y-3">
          {steps.map((step, index) => (
            <li key={step} className="flex gap-3 text-xs leading-relaxed text-muted">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent-soft text-[10px] font-bold text-primary">
                {index + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
      </GlassCard>

      <div className="mt-5 flex flex-wrap gap-2">
        <ButtonLink href="/planner" size="sm">
          Plan a trip
        </ButtonLink>
        <ButtonLink href="/safety" variant="secondary" size="sm">
          Safety resources
        </ButtonLink>
      </div>

      <p className="mt-6 text-[10px] leading-relaxed text-muted">
        WanderWise is not a travel agency or a safety authority. Verify prices, opening hours, entry
        rules and local advice before booking. The hero illustration is a custom placeholder and is
        safe to replace.{" "}
        <Link href="/planner" className="link-accent">
          Start a plan
        </Link>
        .
      </p>
    </main>
  );
}
