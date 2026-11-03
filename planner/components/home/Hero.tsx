"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowDown,
  Compass,
  HeartHandshake,
  Send,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";

const badges = [
  { label: "Smart Planning", icon: Sparkles },
  { label: "Budget Friendly", icon: Wallet },
  { label: "Safety First", icon: ShieldCheck },
  { label: "100% Personalized", icon: HeartHandshake },
];

export function Hero() {
  return (
    <section className="relative mx-auto max-w-7xl px-4 pb-28 pt-12 sm:px-6 sm:pb-36 sm:pt-16 lg:pt-20">
      <div className="grid items-center gap-10 lg:grid-cols-[1.12fr_0.88fr]">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-white/70 bg-white/55 px-3 py-1.5 text-xs font-semibold text-accent shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-white/10">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-50" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
            </span>
            Your personal AI travel agent
          </div>

          <h1 className="mt-5 text-5xl font-extrabold leading-[1.02] tracking-tight text-ink sm:text-6xl lg:text-7xl">
            Where to{" "}
            <span className="relative inline-block font-script font-semibold italic text-accent">
              next?
              <svg
                aria-hidden="true"
                viewBox="0 0 150 16"
                className="absolute -bottom-2 left-0 h-3.5 w-full overflow-visible text-accent/70"
              >
                <path
                  d="M4 12 C 34 3, 84 3, 146 9"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <span className="relative ml-3 hidden h-10 w-10 align-middle text-accent sm:inline-block">
              <Send className="absolute left-0 top-0 h-7 w-7 -rotate-12" aria-hidden="true" />
              <svg
                aria-hidden="true"
                viewBox="0 0 80 30"
                className="absolute left-2 top-6 h-6 w-20 text-accent/55"
              >
                <path
                  d="M2 8 C 24 24, 48 25, 76 6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeDasharray="2 6"
                  strokeLinecap="round"
                />
              </svg>
            </span>
          </h1>

          <p className="mt-6 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
            Let TripWise plan your perfect journey — personalized, safe and unforgettable.
            Tell us as much or as little as you like.
          </p>

          <div className="mt-7 flex flex-wrap gap-2">
            {badges.map(({ label, icon: Icon }) => (
              <span
                key={label}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/70 bg-white/55 px-3 py-1.5 text-xs font-semibold text-ink shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-white/10"
              >
                <Icon className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                {label}
              </span>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a href="#planner" className="btn-primary">
              Start planning
              <ArrowDown className="h-4 w-4" aria-hidden="true" />
            </a>
            <Link href="/explore" className="btn-secondary">
              <Compass className="h-4 w-4 text-accent" aria-hidden="true" />
              Explore ideas
            </Link>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.6, delay: 0.1 }}
          className="relative mx-auto w-full max-w-xl"
        >
          <div className="glass p-3 sm:p-4">
            <div className="overflow-hidden rounded-[20px]">
              {/* Replace this placeholder with your own photo at /public/hero.svg or update the src. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/hero.svg"
                alt="Illustration of a traveller with a backpack looking over a Greek-island-style sea view, beside a signpost reading Explore, Discover, Travel, Repeat."
                className="h-auto w-full"
                width={880}
                height={680}
              />
            </div>
          </div>

          <div className="glass absolute -left-3 bottom-10 hidden items-center gap-3 p-3 sm:flex">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                Safety aware
              </p>
              <p className="text-sm font-bold text-ink">Advisories checked</p>
            </div>
          </div>

          <div className="glass absolute -right-2 top-8 hidden items-center gap-2 px-3 py-2 sm:flex">
            <Wallet className="h-4 w-4 text-accent" aria-hidden="true" />
            <p className="text-xs font-semibold text-ink">Budget-first ideas</p>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
