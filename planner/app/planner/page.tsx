import type { Metadata } from "next";

import { PlannerForm } from "@/components/planner/PlannerForm";
import { APP_NAME } from "@/lib/appName";

export const metadata: Metadata = {
  title: `Plan your trip · ${APP_NAME}`,
  description:
    "Tell WanderWise where and when you want to travel, then generate a personalised itinerary with budgets, safety notes and live travel details.",
};

export default function PlannerPage() {
  return (
    <main className="mx-auto max-w-7xl px-3 pb-10 pt-8 sm:px-6">
      <div className="mb-5 px-1">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent">Planner</p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          Plan your trip
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
          Fill in as much as you like. Every field is optional, and your answers stay in place when
          you visit another page and come back.
        </p>
      </div>

      <PlannerForm />
    </main>
  );
}
