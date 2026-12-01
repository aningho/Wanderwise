"use client";

import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";

import { Parallax } from "@/components/motion/Parallax";
import { Sticker } from "@/components/motion/Sticker";
import { Compass } from "@/components/illustrations/Compass";
import { Plane } from "@/components/illustrations/Plane";
import { Stamp } from "@/components/illustrations/Stamp";

gsap.registerPlugin(useGSAP, ScrollTrigger, SplitText);

/**
 * Scene 4: lagoon statement. Words fill from 20% to 100% as the section moves
 * through the viewport. SplitText keeps an aria-label with the full sentence.
 */
export function Statement() {
  const root = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);

  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const heading = title.current;
        if (!heading) return;

        const split = SplitText.create(heading, {
          type: "words",
          aria: "auto",
          wordsClass: "split-word",
        });

        const tween = gsap.fromTo(
          split.words,
          { opacity: 0.2 },
          {
            opacity: 1,
            stagger: 0.12,
            ease: "none",
            immediateRender: false,
            scrollTrigger: {
              trigger: heading,
              start: "top 82%",
              end: "bottom 55%",
              scrub: 0.6,
            },
          },
        );

        return () => {
          tween.scrollTrigger?.kill();
          tween.kill();
          split.revert();
        };
      });

      return () => media.revert();
    },
    { scope: root },
  );

  return (
    <section
      ref={root}
      aria-labelledby="statement-heading"
      className="relative -mt-2 overflow-hidden rounded-[40px] border-y-4 border-ink bg-lagoon py-20 text-paper sm:rounded-[56px] sm:py-28"
    >
      <div className="section-shell relative z-10">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-sun">
            Why WanderWise
          </p>
          <Sticker rotate={3} tone="coral" className="text-[10px]">
            No spreadsheets harmed
          </Sticker>
        </div>

        <h2
          ref={title}
          id="statement-heading"
          className="display mt-6 max-w-[18ch] text-[clamp(2.8rem,8vw,7.5rem)] leading-[0.9] text-paper"
        >
          Less planning admin. More trip.
        </h2>

        <p className="mt-8 max-w-2xl text-base leading-relaxed text-paper/80 sm:text-lg">
          We show assumptions and sources instead of pretending every number is certain.
        </p>
      </div>

      <Parallax strength={18} className="pointer-events-none absolute -right-2 top-10 z-0 hidden w-28 sm:block lg:w-40">
        <Stamp className="h-auto w-full rotate-6 opacity-90" />
      </Parallax>
      <Parallax strength={26} className="pointer-events-none absolute -left-6 bottom-8 z-0 hidden w-24 sm:block lg:w-32">
        <Compass className="h-auto w-full -rotate-6 opacity-90" />
      </Parallax>
      <Parallax strength={10} className="pointer-events-none absolute right-[18%] bottom-12 z-0 hidden w-20 lg:block">
        <Plane className="h-auto w-full rotate-6 opacity-80" />
      </Parallax>

      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-3 bg-coral"
      />
    </section>
  );
}
