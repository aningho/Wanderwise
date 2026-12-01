"use client";

import Link from "next/link";
import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowRight } from "lucide-react";

import { Magnetic } from "@/components/motion/Magnetic";
import { SplitReveal } from "@/components/motion/SplitReveal";
import { Sticker } from "@/components/motion/Sticker";
import { Plane } from "@/components/illustrations/Plane";
import { Stamp } from "@/components/illustrations/Stamp";
import { Suitcase } from "@/components/illustrations/Suitcase";

gsap.registerPlugin(useGSAP, ScrollTrigger);

/** Scene 9: coral closing poster with a magnetic round CTA and dropping props. */
export function HomeCta() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const drops = gsap.utils.toArray<HTMLElement>("[data-cta-drop]", root.current);
        const timeline = gsap.timeline({
          scrollTrigger: {
            trigger: root.current,
            start: "top 70%",
            once: true,
          },
        });

        if (drops.length) {
          timeline.from(drops, {
            y: -70,
            opacity: 0,
            rotate: -8,
            duration: 0.7,
            stagger: 0.09,
            ease: "back.out(1.6)",
          });
        }

        return () => timeline.kill();
      });
      return () => media.revert();
    },
    { scope: root },
  );

  return (
    <section
      ref={root}
      aria-labelledby="closing-heading"
      className="relative overflow-hidden border-y-4 border-ink bg-coral py-20 text-ink sm:py-28"
    >
      <div className="section-shell relative z-10 text-center">
        <p className="text-xs font-bold uppercase tracking-[0.18em]">Ready when you are</p>
        <SplitReveal
          as="h2"
          id="closing-heading"
          type="lines"
          start="top 82%"
          className="display display-h1 mx-auto mt-4 max-w-5xl text-ink"
        >
          Ready to plan your trip?
        </SplitReveal>
        <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-ink sm:text-lg">
          Start with one detail. We will suggest the rest.
        </p>

        <div className="mt-9 flex flex-col items-center gap-5">
          <Magnetic strength={14}>
            <Link
              href="/planner"
              className="group grid h-36 w-36 place-items-center rounded-full border-2 border-ink bg-sun text-center shadow-[6px_6px_0_var(--ink)] transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[8px_8px_0_var(--ink)] active:translate-x-[3px] active:translate-y-[3px] active:shadow-none sm:h-40 sm:w-40"
            >
              <span>
                <span className="display block text-lg leading-none sm:text-xl">Start</span>
                <span className="display block text-lg leading-none sm:text-xl">planning</span>
                <ArrowRight className="mx-auto mt-2 h-5 w-5 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </span>
            </Link>
          </Magnetic>

          <div className="flex flex-wrap justify-center gap-2">
            <Sticker rotate={-4} tone="paper" className="text-[11px]">
              Pack light
            </Sticker>
            <Sticker rotate={3} tone="sun" className="text-[11px]">
              Window seat?
            </Sticker>
          </div>
        </div>
      </div>

      <div
        data-cta-drop
        aria-hidden="true"
        className="pointer-events-none absolute -left-8 bottom-2 w-28 rotate-[-8deg] sm:left-6 sm:w-40 lg:left-16 lg:w-52"
      >
        <Suitcase className="h-auto w-full" />
      </div>
      <div
        data-cta-drop
        aria-hidden="true"
        className="pointer-events-none absolute -right-4 top-8 w-20 rotate-6 sm:right-10 sm:w-28"
      >
        <Stamp className="h-auto w-full" />
      </div>
      <div
        data-cta-drop
        aria-hidden="true"
        className="pointer-events-none absolute right-[18%] top-[18%] hidden w-16 -rotate-6 lg:block"
      >
        <Plane className="h-auto w-full" />
      </div>
    </section>
  );
}
