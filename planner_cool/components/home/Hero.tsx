"use client";

import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import {
  ArrowRight,
  Compass,
  HeartHandshake,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";

import { ButtonLink, Eyebrow } from "@/components/wander";
import { Parallax } from "@/components/motion/Parallax";
import { Sticker } from "@/components/motion/Sticker";
import { Stamp } from "@/components/illustrations/Stamp";
import { Sun } from "@/components/illustrations/Sun";
import { Mountains } from "@/components/illustrations/Mountains";
import { Sea } from "@/components/illustrations/Sea";
import { Backpacker } from "@/components/illustrations/Backpacker";
import { Signpost } from "@/components/illustrations/Signpost";
import { Plane } from "@/components/illustrations/Plane";
import { SamplePlanCard } from "./SamplePlanCard";

const highlights = [
  { label: "Smart Planning", icon: Sparkles, rotate: -5, position: "lg:right-0 lg:top-2" },
  { label: "Budget Friendly", icon: Wallet, rotate: 4, position: "lg:left-[52%] lg:top-[38%]" },
  { label: "Safety First", icon: ShieldCheck, rotate: -3, position: "lg:right-0 lg:bottom-[28%]" },
  {
    label: "100% Personalized",
    icon: HeartHandshake,
    rotate: 5,
    position: "lg:bottom-0 lg:left-[55%]",
  },
];

export function Hero() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const timeline = gsap.timeline({ defaults: { ease: "expo.out" } });
        timeline
          .from("[data-hero-line]", {
            yPercent: 115,
            duration: 0.9,
            stagger: 0.09,
          })
          .from(
            "[data-hero-fade]",
            { y: 16, opacity: 0, duration: 0.6, stagger: 0.08 },
            "-=0.55",
          )
          .from(
            "[data-hero-sticker-inner]",
            { scale: 0, opacity: 0, duration: 0.45, stagger: 0.07, ease: "back.out(1.8)" },
            "-=0.35",
          )
          .from(
            "[data-hero-art]",
            { opacity: 0, y: 26, rotate: 3, duration: 0.75 },
            "-=0.75",
          )
          .from(
            "[data-art-layer]",
            { opacity: 0, y: 16, duration: 0.55, stagger: 0.06 },
            "-=0.55",
          );

        return () => timeline.kill();
      });
      return () => media.revert();
    },
    { scope: root },
  );

  return (
    <section
      ref={root}
      aria-labelledby="hero-heading"
      className="hero-section section-shell relative overflow-x-clip pb-20 pt-8 sm:pb-24 sm:pt-12"
    >
      <div className="grid items-center gap-10 lg:grid-cols-[1.02fr_0.98fr] lg:gap-8">
        <div className="min-w-0">
          <div data-hero-fade>
            <Eyebrow>Your personal AI travel agent</Eyebrow>
          </div>

          <div className="relative mt-5">
            <h1
              id="hero-heading"
              className="hero-title display text-[clamp(4rem,11vw,9.5rem)] text-ink"
            >
              <span className="block overflow-hidden">
                <span data-hero-line className="block">
                  WHERE
                </span>
              </span>
              <span className="my-1 block overflow-hidden sm:my-2">
                <span data-hero-line className="inline-block -rotate-2 border-2 border-ink bg-coral px-3 leading-[0.85] shadow-[5px_5px_0_var(--ink)] sm:px-5">
                  TO
                </span>
              </span>
              <span className="block overflow-hidden">
                <span data-hero-line className="block">
                  NEXT?
                </span>
              </span>
            </h1>

            <ul className="absolute inset-0 hidden lg:block" aria-label="WanderWise highlights">
              {highlights.map(({ label, icon: Icon, rotate, position }) => (
                <li key={label} className={`absolute ${position}`}>
                  <span data-hero-sticker-inner className="inline-block">
                    <Sticker rotate={rotate} tone="paper" decorative={false} className="text-[11px]">
                      <Icon className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                      {label}
                    </Sticker>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <p
            data-hero-fade
            className="hero-copy mt-6 max-w-xl text-base leading-relaxed text-muted sm:text-lg"
          >
            Let WanderWise plan your perfect journey — personalized, safe and unforgettable.
            Tell us as much or as little as you like.
          </p>

          <div data-hero-fade className="hero-actions mt-7 flex flex-wrap items-center gap-3">
            <ButtonLink
              href="/planner"
              size="lg"
              arrow={<ArrowRight className="h-4 w-4" />}
            >
              Start planning
            </ButtonLink>
            <ButtonLink href="/explore" variant="secondary" size="lg">
              <Compass className="h-4 w-4 text-ember" aria-hidden="true" />
              Explore ideas
            </ButtonLink>
          </div>

          <ul
            data-hero-fade
            aria-label="WanderWise highlights"
            className="mt-7 flex flex-wrap gap-2 lg:hidden"
          >
            {highlights.map(({ label, icon: Icon, rotate }) => (
              <li key={label}>
                <Sticker rotate={rotate} tone="paper" decorative={false} className="text-[11px]">
                  <Icon className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                  {label}
                </Sticker>
              </li>
            ))}
          </ul>
        </div>

        <Parallax strength={8} className="relative mx-auto w-full max-w-[33rem]">
          <div
            data-hero-art
            className="relative rotate-[1.8deg] rounded-[28px] border-2 border-ink bg-card p-2.5 shadow-[10px_10px_0_var(--ink)] sm:p-3"
          >
            <div className="relative aspect-[4/3] overflow-hidden rounded-[18px] border-2 border-ink bg-sky">
              <div
                data-art-layer
                className="absolute left-5 top-5 z-20 w-14 rotate-6 sm:w-16"
              >
                <Stamp className="h-auto w-full" />
              </div>

              <div data-art-layer className="absolute -right-2 top-2 z-10 w-24 sm:w-32">
                <Sun className="h-auto w-full" />
              </div>

              <div data-art-layer className="absolute left-8 top-10 z-10 w-14">
                <Plane className="h-auto w-full" />
              </div>

              <div
                aria-hidden="true"
                className="absolute right-[28%] top-[26%] h-5 w-16 rounded-full border-2 border-ink bg-card/90"
              />
              <div
                aria-hidden="true"
                className="absolute right-[14%] top-[20%] h-4 w-10 rounded-full border-2 border-ink bg-card/90"
              />

              <div data-art-layer className="absolute inset-x-0 bottom-[20%] z-10 h-[58%]">
                <Mountains className="h-full w-full" />
              </div>

              <div data-art-layer className="absolute inset-x-0 bottom-0 z-10 h-[34%]">
                <Sea className="h-full w-full" />
              </div>

              <div
                data-art-layer
                className="absolute bottom-[7%] left-[8%] z-20 w-[25%] max-w-[120px]"
              >
                <Backpacker className="h-auto w-full" />
              </div>

              <div
                data-art-layer
                className="absolute bottom-[8%] right-[4%] z-20 w-[24%] max-w-[112px]"
              >
                <Signpost className="h-auto w-full" />
              </div>

              <div className="absolute inset-x-0 top-0 z-30 flex items-center justify-between border-b-2 border-ink bg-card/95 px-3 py-1.5">
                <span className="text-[9px] font-bold uppercase tracking-[0.16em]">
                  Postcard from somewhere sunny
                </span>
                <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-muted">
                  Illustration
                </span>
              </div>
            </div>

            <div className="pointer-events-none absolute -bottom-4 left-4 z-30 hidden sm:block">
              <Sticker rotate={-4} tone="sun">
                Window seat?
              </Sticker>
            </div>
            <div className="pointer-events-none absolute -right-4 top-[42%] z-30 hidden sm:block">
              <Sticker rotate={5} tone="sky">
                Golden hour
              </Sticker>
            </div>
            <div className="pointer-events-none absolute -left-3 -top-4 z-30 hidden md:block">
              <Sticker rotate={-8}>Chai stop</Sticker>
            </div>

            <div className="absolute -bottom-6 -left-6 z-40 hidden xl:block">
              <SamplePlanCard />
            </div>
          </div>
        </Parallax>
      </div>
    </section>
  );
}
