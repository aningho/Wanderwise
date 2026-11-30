import type { Metadata } from "next";

import { PlannerForm } from "@/components/planner/PlannerForm";
import { APP_NAME } from "@/lib/appName";
import { Reveal, SectionHeading } from "@/components/wander";

export const metadata: Metadata = {
  title: `Plan your trip · ${APP_NAME}`,
  description:
    "Tell WanderWise where and when you want to travel, then generate a personalised itinerary with budgets, safety notes and live travel details.",
};

export default function PlannerPage() {
  return (
    <main className="mx-auto max-w-[1200px] px-4 pb-16 pt-10 sm:px-6">
      <Reveal className="mb-6 px-1">
        <SectionHeading
          eyebrow="Planner"
          level={1}
          headingId="planner-heading"
          title="Plan your trip"
          description="Fill in as much as you like. Every field is optional, and your answers stay in place when you visit another page and come back."
        />
      </Reveal>

      <PlannerForm />
    </main>
  );
}
