import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList, MapPinned, PlaneTakeoff, Sparkles } from "lucide-react";

import { FeatureStrip } from "@/components/home/FeatureStrip";
import { Hero } from "@/components/home/Hero";
import { APP_NAME } from "@/lib/appName";

export const metadata: Metadata = {
  title: `${APP_NAME} — plan your perfect journey`,
  description:
    "Turn a few travel preferences into realistic destination ideas and day-by-day plans with WanderWise.",
};

const steps = [
  {
    icon: ClipboardList,
    title: "Tell us a little",
    text: "Add a destination or just a budget and some dates. Every field is optional.",
  },
  {
    icon: MapPinned,
    title: "We find and plan",
    text: "WanderWise compares places, checks live details and builds a realistic itinerary.",
  },
  {
    icon: PlaneTakeoff,
    title: "Book and go",
    text: "Review, edit and save the plan. Book directly with the partner sites when ready.",
  },
];

export default function HomePage() {
  return (
    <main>
      <Hero />
      <FeatureStrip />

      <section className="mx-auto max-w-7xl px-4 pb-8 sm:px-6" aria-labelledby="how-heading">
        <div className="glass p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent">How it works</p>
          <h2 id="how-heading" className="section-title mt-1">
            Three steps from an idea to a plan
          </h2>
          <div className="mt-5 grid gap-3 md:grid-cols-3">
            {steps.map(({ icon: Icon, title, text }, index) => (
              <div key={title} className="rounded-2xl border border-white/60 bg-white/45 p-4">
                <div className="flex items-center justify-between">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent-soft text-accent">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="text-2xl font-extrabold text-accent/20">0{index + 1}</span>
                </div>
                <h3 className="mt-3 text-sm font-bold text-ink">{title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-muted">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <div className="glass relative overflow-hidden p-8 text-center sm:p-10">
          <div
            aria-hidden="true"
            className="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-accent-soft blur-2xl"
          />
          <div className="relative">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-accent-soft text-accent">
              <Sparkles className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-ink">
              Ready to plan your trip?
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-muted">
              Start with one detail. WanderWise will show its assumptions and build something you
              can actually follow.
            </p>
            <Link href="/planner" className="btn-primary mt-5 text-xs">
              Start planning
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
