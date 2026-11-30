import Link from "next/link";
import { Heart, Phone, Send, ShieldCheck } from "lucide-react";

import { APP_NAME } from "@/lib/appName";
import { GlassCard } from "@/components/wander";

export function Footer() {
  return (
    <footer className="no-print relative px-4 pb-8 sm:px-5">
      <GlassCard className="mx-auto max-w-[1152px] p-6 sm:p-8">
        <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
          <div>
            <div className="flex items-center gap-2">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-primary to-accent-strong text-primary-foreground shadow-md shadow-primary/25">
                <Send className="h-4 w-4 -rotate-12" aria-hidden="true" />
              </span>
              <span className="text-lg font-extrabold tracking-tight text-ink">{APP_NAME}</span>
            </div>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted">
              A calmer way to plan a trip: one form, sensible assumptions and a plan you can
              actually follow.
            </p>
          </div>

          <nav aria-labelledby="footer-explore">
            <h2 id="footer-explore" className="eyebrow text-ink">
              Explore
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-muted">
              <li>
                <Link className="transition hover:text-primary" href="/discover">
                  Discover
                </Link>
              </li>
              <li>
                <Link className="transition hover:text-primary" href="/explore">
                  Explore ideas
                </Link>
              </li>
              <li>
                <Link className="transition hover:text-primary" href="/trips">
                  My Trips
                </Link>
              </li>
            </ul>
          </nav>

          <nav aria-labelledby="footer-safety">
            <h2 id="footer-safety" className="eyebrow text-ink">
              Plan safely
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-muted">
              <li>
                <Link className="transition hover:text-primary" href="/safety">
                  Safety &amp; advisories
                </Link>
              </li>
              <li>
                <Link className="transition hover:text-primary" href="/about">
                  About WanderWise
                </Link>
              </li>
              <li>
                <Link className="transition hover:text-primary" href="/planner">
                  Plan a trip
                </Link>
              </li>
            </ul>
          </nav>

          <div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-rose-700">
                <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Emergency in India
              </p>
              <p className="mt-1.5 text-sm font-semibold text-ink">
                112 <span className="font-normal text-muted">·</span> Ambulance 108
              </p>
            </div>
            <div className="mt-3 flex items-start gap-2 text-sm text-muted">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <p className="text-xs leading-relaxed">
                We only ask for what we need to create your plan. Guest trips stay on this
                device; sign in to sync them to your account.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-2 border-t border-border/70 pt-4 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {APP_NAME}. Built as a learning project.
          </p>
          <p className="flex items-center gap-1">
            Made for curious travellers
            <Heart className="h-3 w-3 text-primary" aria-hidden="true" />
          </p>
        </div>
      </GlassCard>
    </footer>
  );
}
