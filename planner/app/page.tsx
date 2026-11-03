import { FeatureStrip } from "@/components/home/FeatureStrip";
import { Hero } from "@/components/home/Hero";
import { PlannerForm } from "@/components/planner/PlannerForm";

export default function HomePage() {
  return (
    <main>
      <Hero />
      <section
        id="planner"
        aria-label="Trip planner"
        className="relative z-10 mx-auto -mt-20 max-w-7xl px-3 sm:-mt-28 sm:px-6"
      >
        <PlannerForm />
      </section>
      <FeatureStrip />
    </main>
  );
}
