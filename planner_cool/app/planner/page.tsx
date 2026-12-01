import type { Metadata } from "next";

import { PlannerForm } from "@/components/planner/PlannerForm";
import { Sticker } from "@/components/motion/Sticker";
import { APP_NAME } from "@/lib/appName";

export const metadata: Metadata = {
  title: `Plan your trip · ${APP_NAME}`,
  description:
    "Tell WanderWise where and when you want to travel, then generate a personalised itinerary with budgets, safety notes and live travel details.",
};

export default function PlannerPage() {
  return (
    <main className="section-shell pb-16 pt-8 sm:pt-10">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3 px-1">
        <div>
          <p className="eyebrow">Planner</p>
          <h1
            id="planner-heading"
            className="display mt-2 text-[clamp(2.8rem,7.5vw,6.5rem)] leading-[0.9] text-ink"
          >
            Plan your trip
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
            Fill in as much as you like. Every field is optional, and your answers stay in place
            when you visit another page and come back.
          </p>
        </div>
        <Sticker rotate={-4} tone="sky" className="mb-2">
          Pack light
        </Sticker>
      </div>

      <PlannerForm />
    </main>
  );
}
