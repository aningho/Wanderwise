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

export const metadata: Metadata = {
  title: `About · ${APP_NAME}`,
  description:
    "How WanderWise turns a short form into a realistic, safety-aware travel plan — and the limits of AI travel advice.",
};

export default function AboutPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <header className="glass p-6 sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent">About WanderWise</p>
        <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-ink">
          A calmer way to plan a trip
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">
          WanderWise is a learning project that turns a short form into a realistic travel plan. It
          asks only what matters, makes sensible assumptions when fields are empty, and shows those
          assumptions instead of hiding them.
        </p>
      </header>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {[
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
        ].map(({ icon: Icon, title, text }) => (
          <div key={title} className="glass-soft p-4">
            <Icon className="h-5 w-5 text-accent" aria-hidden="true" />
            <h2 className="mt-2 text-sm font-bold text-ink">{title}</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">{text}</p>
          </div>
        ))}
      </div>

      <section className="glass mt-4 p-6">
        <h2 className="text-lg font-extrabold text-ink">How it works</h2>
        <ol className="mt-3 space-y-3">
          {[
            "Tell us as much or as little as you like. One field is enough.",
            "If you have no destination, we compare three places on cost, travel time, weather and fit.",
            "Pick one and we build a day-by-day plan with transport, food, budget, safety and backups.",
            "Edit activities, ask a what-if, save the trip and print or copy it.",
          ].map((step, index) => (
            <li key={step} className="flex gap-3 text-xs leading-relaxed text-muted">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent-soft text-[10px] font-bold text-accent">
                {index + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-5 flex flex-wrap gap-2">
        <Link href="/planner" className="btn-primary text-xs">
          Plan a trip
        </Link>
        <Link href="/safety" className="btn-secondary text-xs">
          Safety resources
        </Link>
      </div>

      <p className="mt-6 text-[10px] leading-relaxed text-muted">
        WanderWise is not a travel agency or a safety authority. Verify prices, opening hours, entry
        rules and local advice before booking. The hero illustration is a custom placeholder and is
        safe to replace.
      </p>
    </main>
  );
}
