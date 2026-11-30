"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useRef } from "react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react";
import { Compass, HeartHandshake, Send, ShieldCheck, Sparkles, Wallet } from "lucide-react";

import {
  ButtonLink,
  Eyebrow,
  FloatingBadge,
  GradientText,
  IconTile,
  Reveal,
} from "@/components/wander";

const SamplePlanCard = dynamic(() => import("./SamplePlanCard").then((mod) => mod.SamplePlanCard), {
  ssr: false,
});

const trustBadges = [
  { label: "Smart Planning", icon: Sparkles },
  { label: "Budget Friendly", icon: Wallet },
  { label: "Safety First", icon: ShieldCheck },
  { label: "100% Personalized", icon: HeartHandshake },
];

export function Hero() {
  const reduced = useReducedMotion();
  const frameRef = useRef<HTMLDivElement>(null);

  // Subtle pointer parallax, max 8px. Values are normalised -0.5..0.5.
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const springX = useSpring(pointerX, { stiffness: 120, damping: 20, mass: 0.4 });
  const springY = useSpring(pointerY, { stiffness: 120, damping: 20, mass: 0.4 });
  const parallaxX = useTransform(springX, [-0.5, 0.5], [-8, 8]);
  const parallaxY = useTransform(springY, [-0.5, 0.5], [-8, 8]);

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (reduced || event.pointerType !== "mouse") return;
    const rect = frameRef.current?.getBoundingClientRect();
    if (!rect) return;
    pointerX.set((event.clientX - rect.left) / rect.width - 0.5);
    pointerY.set((event.clientY - rect.top) / rect.height - 0.5);
  }

  function handlePointerLeave() {
    pointerX.set(0);
    pointerY.set(0);
  }

  return (
    <section className="relative mx-auto max-w-[1200px] overflow-x-clip px-4 pb-24 pt-12 sm:px-6 sm:pb-28 lg:pt-16">
      <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10">
        {/* ----- Text column ----- */}
        <div className="min-w-0">
          <Reveal>
            <Eyebrow>Your personal AI travel agent</Eyebrow>
          </Reveal>

          <Reveal delay={0.06}>
            <h1 className="mt-5 text-[clamp(2.75rem,6vw,5rem)] font-extrabold leading-[1.05] tracking-[-0.03em] text-ink">
              Where to{" "}
              <span className="relative inline-block font-script font-semibold italic">
                <GradientText underline>next?</GradientText>
              </span>
              {/* Paper plane on a slow dashed loop, hidden from screen readers. */}
              <span
                aria-hidden="true"
                className="relative ml-2 hidden h-10 w-10 align-middle sm:inline-block"
              >
                <motion.span
                  className="absolute left-0 top-0"
                  animate={
                    reduced
                      ? undefined
                      : { x: [0, 6, 10, 6, 0], y: [0, -4, 2, 6, 0], rotate: [-12, -4, -8, -14, -12] }
                  }
                  transition={{ duration: 12, repeat: Infinity, ease: "easeInOut" }}
                >
                  <Send className="h-7 w-7 text-primary" strokeWidth={1.75} />
                </motion.span>
                <svg viewBox="0 0 80 30" className="absolute left-2 top-6 h-6 w-20 text-primary/60">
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
          </Reveal>

          <Reveal delay={0.12}>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
              Let WanderWise plan your perfect journey — personalized, safe and unforgettable.
              Tell us as much or as little as you like.
            </p>
          </Reveal>

          <Reveal delay={0.18}>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <ButtonLink href="/planner" size="lg" arrow={<Send className="h-4 w-4" />}>
                Start planning
              </ButtonLink>
              <ButtonLink
                href="/explore"
                variant="secondary"
                size="lg"
                className="gap-2 bg-white/70"
              >
                <Compass className="h-4 w-4 text-primary" aria-hidden="true" />
                Explore ideas
              </ButtonLink>
            </div>
          </Reveal>

          <Reveal delay={0.24}>
            <ul className="mt-8 flex flex-wrap gap-2">
              {trustBadges.map(({ label, icon: Icon }) => (
                <li
                  key={label}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/80 bg-white/55 px-3 py-1.5 text-xs font-semibold text-ink shadow-sm backdrop-blur-md"
                >
                  <Icon className="h-3.5 w-3.5 text-primary" strokeWidth={1.75} aria-hidden="true" />
                  {label}
                </li>
              ))}
            </ul>
          </Reveal>
        </div>

        {/* ----- Visual column ----- */}
        <div
          ref={frameRef}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          className="relative mx-auto w-full max-w-[34rem] pt-6 lg:pt-0"
        >
          <Reveal delay={0.1} y={0}>
            <motion.div style={{ x: parallaxX, y: parallaxY }} className="relative">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -inset-8 -z-10 rounded-[48px] bg-primary/15 blur-3xl"
              />

              <div className="glass overflow-hidden p-2.5 sm:p-3">
                <div className="relative overflow-hidden rounded-[20px]">
                  <Image
                    src="/hero.svg"
                    alt="Illustration of a traveller with a backpack looking over a Greek-island-style sea view, beside a signpost reading Explore, Discover, Travel, Repeat."
                    width={880}
                    height={680}
                    priority
                    sizes="(min-width: 1024px) 34rem, 100vw"
                    className="h-auto w-full"
                  />
                </div>
              </div>

              {/* Floating badges. Shown only in the desktop two-column hero so
                  they never sit on top of the artwork in the stacked layout. */}
              <FloatingBadge
                phase={0}
                className="absolute -right-4 bottom-[18%] hidden p-3 lg:flex"
              >
                <IconTile icon={ShieldCheck} size="sm" />
                <span>
                  <span className="block text-[11px] font-semibold uppercase tracking-wide text-muted">
                    Safety aware
                  </span>
                  <span className="block text-sm font-bold text-ink">Advisories checked</span>
                </span>
              </FloatingBadge>

              <FloatingBadge phase={2.5} className="absolute -right-3 top-6 hidden px-3 py-2 lg:flex">
                <Wallet className="h-4 w-4 text-primary" strokeWidth={1.75} aria-hidden="true" />
                <span className="text-xs font-semibold text-ink">Budget-first ideas</span>
              </FloatingBadge>

              {/* Decorative sample plan. Deliberately aria-hidden and labelled. */}
              <SamplePlanCard />
            </motion.div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
