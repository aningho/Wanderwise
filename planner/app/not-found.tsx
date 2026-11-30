import type { Metadata } from "next";
import { Compass, MapPin } from "lucide-react";

import { ButtonLink, GlassCard, GradientText } from "@/components/wander";

export const metadata: Metadata = {
  title: "Page not found · WanderWise",
};

/**
 * 404 page. Keeps the light glass language and offers one clear next step
 * instead of a dead end.
 */
export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-2xl items-center px-4 py-16 sm:px-6">
      <GlassCard className="w-full p-8 text-center sm:p-12" glow>
        <span
          className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-accent-soft via-white to-sky-100 text-primary ring-1 ring-inset ring-white/70"
          aria-hidden="true"
        >
          <Compass className="h-8 w-8" strokeWidth={1.75} />
        </span>

        <p className="eyebrow mt-6">Error 404</p>
        <h1 className="mt-2 text-[clamp(1.75rem,4vw,2.75rem)] font-bold leading-tight tracking-[-0.02em] text-ink">
          This page took a <GradientText underline>wrong turn</GradientText>
        </h1>
        <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-muted">
          The link may be old, or the page may have moved. Your trips are safe — pick a new
          direction below.
        </p>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <ButtonLink href="/planner" arrow={<MapPin className="h-4 w-4" />}>
            Start planning
          </ButtonLink>
          <ButtonLink href="/" variant="secondary">
            Back home
          </ButtonLink>
        </div>
      </GlassCard>
    </main>
  );
}
