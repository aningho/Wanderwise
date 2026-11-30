import { ArrowRight, Sparkles } from "lucide-react";

import { ButtonLink, GlassCard, Reveal } from "@/components/wander";

/**
 * Closing call to action. Same copy as before, now on a glass panel with a
 * soft violet wash behind the buttons.
 */
export function HomeCta() {
  return (
    <section className="mx-auto max-w-[1200px] px-4 pb-10 sm:px-6">
      <Reveal>
        <GlassCard className="relative overflow-hidden p-6 sm:p-10" glow>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-primary/10 blur-3xl"
          />

          <div className="relative flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
            <div className="max-w-xl">
              <p className="eyebrow">Ready when you are</p>
              <h2 className="mt-2 text-[clamp(1.75rem,3.2vw,2.75rem)] font-bold leading-tight tracking-[-0.02em] text-ink">
                Ready to plan your trip?
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted sm:text-base">
                Start with one detail. We will suggest the rest.
              </p>
            </div>

            <ButtonLink
              href="/planner"
              size="lg"
              className="shrink-0"
              arrow={<ArrowRight className="h-4 w-4" />}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Start planning
            </ButtonLink>
          </div>
        </GlassCard>
      </Reveal>
    </section>
  );
}
