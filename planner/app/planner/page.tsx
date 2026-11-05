import type { Metadata } from "next";

import { PlannerForm } from "@/components/planner/PlannerForm";
import { APP_NAME } from "@/lib/appName";

export const metadata: Metadata = {
  title: `Plan your trip — ${APP_NAME}`,
  description:
    "Tell WanderWise as much or as little as you like and generate a personalized travel plan.",
};

export default function PlannerPage() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <header className="mb-5">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent">Your next journey</p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          Plan your trip
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
          Start with one detail — a place, a budget, dates or an idea. Everything else is optional,
          and WanderWise will show its assumptions.
        </p>
      </header>
      <PlannerForm />
    </main>
  );
}
