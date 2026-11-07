import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, MessageSquareText, PlaneTakeoff, Search } from "lucide-react";

import { FeatureStrip } from "@/components/home/FeatureStrip";
import { Hero } from "@/components/home/Hero";
import { APP_NAME } from "@/lib/appName";

export const metadata: Metadata = {
  title: `${APP_NAME} — plan your perfect journey`,
  description:
    "An AI travel planner that turns a few preferences into a realistic, safety-aware day-by-day trip.",
};

const steps = [
  {
    icon: MessageSquareText,
    title: "Tell us a little",
    text: "Pick a starting city, dates and a budget. Everything else is optional.",
  },
  {
    icon: Search,
    title: "We find and plan",
    text: "WanderWise compares destinations and builds a day-by-day plan with costs and safety notes.",
  },
  {
    icon: PlaneTakeoff,
    title: "Book and go",
    text: "Review the plan, adjust what you like and book directly with the provider.",
  },
];

export default function HomePage() {
  return (
    <main>
      <Hero />
      <FeatureStrip />

      <section
        aria-labelledby="how-it-works-heading"
        className="mx-auto max-w-7xl px-4 pb-14 sm:px-6"
      >
        <div className="mb-6">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent">How it works</p>
          <h2 id="how-it-works-heading" className="section-title mt-1">
            Three steps from idea to itinerary
          </h2>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {steps.map(({ icon: Icon, title, text }, index) => (
            <div key={title} className="glass-soft p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent-soft text-accent">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-xs font-bold text-muted">Step {index + 1}</span>
              </div>
              <h3 className="mt-3 text-sm font-bold text-ink">{title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <div className="glass flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center sm:p-8">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
              Ready to plan your trip?
            </h2>
            <p className="mt-1 text-sm text-muted">
              Start with one detail. We will suggest the rest.
            </p>
          </div>
          <Link href="/planner" className="btn-primary shrink-0">
            Start planning
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </main>
  );
}
