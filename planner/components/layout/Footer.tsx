import Link from "next/link";
import { Heart, Plane, ShieldCheck } from "lucide-react";

import { APP_NAME } from "@/lib/appName";

export function Footer() {
  return (
    <footer className="no-print relative mt-16 px-4 pb-8">
      <div className="mx-auto max-w-7xl border-t border-white/50 py-8 dark:border-white/10">
        <div className="grid gap-8 md:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
          <div>
            <div className="flex items-center gap-2">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-white">
                <Plane className="h-4 w-4 -rotate-12" aria-hidden="true" />
              </span>
              <span className="text-lg font-extrabold text-ink">{APP_NAME}</span>
            </div>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted">
              A calmer way to plan a trip: one form, sensible assumptions and a plan you can
              actually follow.
            </p>
          </div>

          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-ink">Explore</h2>
            <ul className="mt-3 space-y-2 text-sm text-muted">
              <li><Link className="hover:text-accent" href="/discover">Discover</Link></li>
              <li><Link className="hover:text-accent" href="/explore">Explore ideas</Link></li>
              <li><Link className="hover:text-accent" href="/trips">My Trips</Link></li>
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-ink">Plan safely</h2>
            <ul className="mt-3 space-y-2 text-sm text-muted">
              <li><Link className="hover:text-accent" href="/safety">Safety &amp; advisories</Link></li>
              <li><Link className="hover:text-accent" href="/about">About TripWise</Link></li>
              <li><Link className="hover:text-accent" href="/#planner">Plan a trip</Link></li>
            </ul>
          </div>

          <div className="text-sm text-muted">
            <div className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <p>
                We only ask for what we need to create your plan. Saved trips stay in your
                browser in v1.
              </p>
            </div>
            <p className="mt-3 text-xs">
              Emergency in India: <span className="font-semibold text-ink">112</span> · Ambulance{" "}
              <span className="font-semibold text-ink">108</span>
            </p>
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-2 border-t border-white/50 pt-4 text-xs text-muted sm:flex-row sm:items-center sm:justify-between dark:border-white/10">
          <p>© {new Date().getFullYear()} {APP_NAME}. Built as a learning project.</p>
          <p className="flex items-center gap-1">
            Made for curious travellers <Heart className="h-3 w-3 text-accent" aria-hidden="true" />
          </p>
        </div>
      </div>
    </footer>
  );
}
