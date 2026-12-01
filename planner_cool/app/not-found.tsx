import type { Metadata } from "next";
import { Compass, MapPin } from "lucide-react";

import { ButtonLink } from "@/components/wander";
import { Signpost } from "@/components/illustrations/Signpost";

export const metadata: Metadata = {
  title: "Page not found · WanderWise",
};

/**
 * 404 page. A giant signpost and one clear way back instead of a dead end.
 */
export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-3xl items-center px-4 py-16 sm:px-6">
      <div className="glass relative w-full overflow-hidden p-8 text-center sm:p-12">
        <div className="pointer-events-none absolute -right-8 -top-10 hidden w-40 rotate-6 opacity-20 sm:block">
          <Signpost className="h-auto w-full" />
        </div>
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full border-2 border-ink bg-sun text-ink">
          <Compass className="h-8 w-8" strokeWidth={2} aria-hidden="true" />
        </span>

        <p className="eyebrow mt-6">Error 404</p>
        <h1 className="display display-h1 mt-3 text-ink">Lost? Happens.</h1>
        <p className="mx-auto mt-4 max-w-md text-sm font-semibold text-ink">
          This page took a wrong turn.
        </p>
        <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-muted">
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
      </div>
    </main>
  );
}
