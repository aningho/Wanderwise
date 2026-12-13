import Link from "next/link";
import { Heart, Phone, ShieldCheck } from "lucide-react";

import { APP_NAME } from "@/lib/appName";
import { SplitReveal } from "@/components/motion/SplitReveal";
import { Suitcase } from "@/components/illustrations/Suitcase";
import { Stamp } from "@/components/illustrations/Stamp";

export function Footer() {
  return (
    <footer className="no-print on-dark relative mt-16 overflow-hidden rounded-t-[36px] border-t-4 border-ink bg-ink pb-8 pt-12 text-paper sm:mt-24 sm:rounded-t-[56px]">
      <div className="mx-auto w-full max-w-[1240px] px-4 sm:px-6">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1.2fr]">
          <div>
            <div className="flex items-start gap-4">
              <span className="w-20 shrink-0 sm:w-24">
                <Suitcase className="h-auto w-full" />
              </span>
              <div>
                <p className="display text-2xl leading-none">Take the trip.</p>
                <p className="mt-3 max-w-xs text-sm leading-relaxed text-paper/80">
                  A calmer way to plan a trip: one form, sensible assumptions and a plan you can
                  actually follow.
                </p>
              </div>
            </div>
          </div>

          <nav aria-labelledby="footer-explore">
            <h2 id="footer-explore" className="text-xs font-bold uppercase tracking-[0.16em] text-sun">
              Explore
            </h2>
            <ul className="mt-4 space-y-2 text-sm text-paper/85">
              <li>
                <Link className="inline-flex min-h-[44px] items-center transition hover:text-sun" href="/discover">
                  Discover
                </Link>
              </li>
              <li>
                <Link className="inline-flex min-h-[44px] items-center transition hover:text-sun" href="/explore">
                  Explore ideas
                </Link>
              </li>
              <li>
                <Link className="inline-flex min-h-[44px] items-center transition hover:text-sun" href="/trips">
                  My Trips
                </Link>
              </li>
            </ul>
          </nav>

          <nav aria-labelledby="footer-safety">
            <h2 id="footer-safety" className="text-xs font-bold uppercase tracking-[0.16em] text-sun">
              Plan safely
            </h2>
            <ul className="mt-4 space-y-2 text-sm text-paper/85">
              <li>
                <Link className="inline-flex min-h-[44px] items-center transition hover:text-sun" href="/safety">
                  Safety &amp; advisories
                </Link>
              </li>
              <li>
                <Link className="inline-flex min-h-[44px] items-center transition hover:text-sun" href="/about">
                  About WanderWise
                </Link>
              </li>
              <li>
                <Link className="inline-flex min-h-[44px] items-center transition hover:text-sun" href="/planner">
                  Plan a trip
                </Link>
              </li>
            </ul>
          </nav>

          <div>
            <div className="rounded-2xl border-2 border-ink bg-card p-4 text-ink shadow-[4px_4px_0_var(--sun)]">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-danger">
                <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Emergency in India
              </p>
              <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-bold">
                <a
                  href="tel:112"
                  className="rounded-full border-2 border-ink bg-coral px-2.5 py-0.5 text-ink underline-offset-4 hover:underline"
                >
                  112
                </a>
                <span className="text-muted">·</span>
                Ambulance{" "}
                <a href="tel:108" className="underline decoration-2 underline-offset-4">
                  108
                </a>
              </p>
            </div>
            <div className="mt-4 flex items-start gap-2 text-paper/80">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sun" aria-hidden="true" />
              <p className="text-xs leading-relaxed">
                We only ask for what we need to create your plan. Guest trips stay on this device;
                sign in to sync them to your account.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-12 border-t-2 border-paper/20 pt-8">
          <SplitReveal
            as="h2"
            type="chars"
            start="top 96%"
            className="display select-none text-[clamp(3.2rem,14.8vw,12.5rem)] leading-[0.82] tracking-[-0.02em] text-paper"
          >
            {APP_NAME.toUpperCase()}
          </SplitReveal>
          <span aria-hidden="true" className="absolute -right-2 bottom-24 w-20 rotate-6 sm:right-8 sm:w-28">
            <Stamp className="h-auto w-full" />
          </span>
        </div>

        <div className="mt-6 flex flex-col gap-2 text-xs text-paper/70 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {APP_NAME}. Built as a learning project.
          </p>
          <p className="flex items-center gap-1">
            Made for curious travellers
            <Heart className="h-3 w-3 text-coral" aria-hidden="true" />
          </p>
        </div>
        <p className="mt-3 text-[10px] leading-relaxed text-paper/60">
          City search uses{" "}
          <a
            href="https://open-meteo.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-1 underline-offset-2 hover:text-sun"
          >
            Open-Meteo
          </a>{" "}
          and{" "}
          <a
            href="https://www.geonames.org/"
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-1 underline-offset-2 hover:text-sun"
          >
            GeoNames
          </a>{" "}
          (CC BY 4.0).
        </p>
      </div>
    </footer>
  );
}
