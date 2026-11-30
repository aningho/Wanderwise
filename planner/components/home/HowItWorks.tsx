import { MessageSquareText, PlaneTakeoff, Search } from "lucide-react";

import { GlassCard, IconTile, Reveal, SectionHeading } from "@/components/wander";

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

/**
 * Three-step explainer. The connector line is decorative and only drawn on
 * wide screens, where the cards sit in a single row.
 */
export function HowItWorks() {
  return (
    <section
      aria-labelledby="how-it-works-heading"
      className="mx-auto max-w-[1200px] px-4 pb-20 sm:px-6"
    >
      <Reveal>
        <SectionHeading
          eyebrow="How it works"
          headingId="how-it-works-heading"
          title="Three steps from idea to itinerary"
        />
      </Reveal>

      <ol className="relative mt-8 grid gap-4 md:grid-cols-3">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-[16%] right-[16%] top-14 hidden h-px bg-gradient-to-r from-transparent via-primary/25 to-transparent md:block"
        />

        {steps.map(({ icon: Icon, title, text }, index) => (
          <Reveal as="li" key={title} index={index} className="relative">
            <GlassCard soft hover className="h-full p-5">
              <div className="flex items-center justify-between gap-2">
                <IconTile icon={Icon} />
                <span className="text-xs font-bold tabular-nums text-muted">Step {index + 1}</span>
              </div>
              <h3 className="mt-3 text-sm font-bold text-ink">{title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted">{text}</p>
            </GlassCard>
          </Reveal>
        ))}
      </ol>
    </section>
  );
}
