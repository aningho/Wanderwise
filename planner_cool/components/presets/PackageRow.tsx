import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { featuredPackages } from "@/lib/presets/packages";
import { PackageGrid } from "@/components/presets/PackageGrid";

export function PackageRow() {
  const packages = featuredPackages(6);

  return (
    <section aria-labelledby="trips-people-love" className="section-shell py-10 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Ready-made starting points</p>
          <h2 id="trips-people-love" className="display mt-2 text-3xl leading-none text-ink sm:text-4xl">
            Trips people love
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
            Indicative budgets and a sensible first route. Customise the days, group and style,
            then let the planner fill in the real details.
          </p>
        </div>
        <Link href="/explore" className="btn-secondary text-xs">
          Explore all ideas
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <PackageGrid packages={packages} className="mt-5" />
    </section>
  );
}
