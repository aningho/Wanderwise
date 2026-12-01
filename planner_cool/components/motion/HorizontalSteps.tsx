"use client";

import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";

import { Train } from "@/components/illustrations/Train";
import { cn } from "@/lib/utils";

gsap.registerPlugin(useGSAP, ScrollTrigger, DrawSVGPlugin, ScrollToPlugin);

export type HorizontalStep = {
  number: string;
  title: string;
  text: string;
};

export function HorizontalSteps({
  steps,
  className,
}: {
  steps: readonly HorizontalStep[];
  className?: string;
}) {
  const root = useRef<HTMLElement>(null);
  const track = useRef<HTMLOListElement>(null);
  const progress = useRef(0);

  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add(
        "(min-width: 1024px) and (prefers-reduced-motion: no-preference)",
        () => {
          const section = root.current;
          const trackEl = track.current;
          if (!section || !trackEl) return;

          const route = section.querySelector<SVGPathElement>("[data-route-line]");
          const train = section.querySelector<HTMLElement>("[data-train]");
          const distance = () => Math.max(0, trackEl.scrollWidth - window.innerWidth);

          const tween = gsap.to(trackEl, {
            x: () => -distance(),
            ease: "none",
            scrollTrigger: {
              trigger: section,
              start: "top top",
              end: () => `+=${distance() + window.innerHeight * 0.4}`,
              pin: true,
              scrub: 0.6,
              anticipatePin: 1,
              invalidateOnRefresh: true,
              onUpdate: (self) => {
                progress.current = self.progress;
                if (train) {
                  gsap.set(train, { x: self.progress * trackEl.scrollWidth });
                }
              },
            },
          });

          if (route) {
            gsap.fromTo(
              route,
              { drawSVG: "0%" },
              {
                drawSVG: "100%",
                ease: "none",
                scrollTrigger: {
                  trigger: section,
                  start: "top top",
                  end: () => `+=${distance() + window.innerHeight * 0.4}`,
                  scrub: 0.6,
                  invalidateOnRefresh: true,
                },
              },
            );
          }

          return () => {
            tween.scrollTrigger?.kill();
            tween.kill();
          };
        },
      );

      return () => media.revert();
    },
    { scope: root },
  );

  // Keyboard focus can reach a panel that is translated off screen. Move the
  // page scroll to that panel's section of the pinned timeline.
  function focusPanel(event: React.FocusEvent<HTMLLIElement>) {
    if (!window.matchMedia("(min-width: 1024px)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const panels = Array.from(
      track.current?.querySelectorAll<HTMLLIElement>("[data-step-panel]") ?? [],
    );
    const index = panels.indexOf(event.currentTarget);
    if (index < 0) return;
    const trigger = ScrollTrigger.getAll().find(
      (item) => item.trigger === root.current && item.pin,
    );
    if (!trigger) return;
    const offset = (index / Math.max(1, panels.length - 1)) * (trigger.end - trigger.start);
    gsap.to(window, {
      duration: 0.6,
      ease: "power2.inOut",
      scrollTo: trigger.start + offset,
    });
  }

  return (
    <section
      ref={root}
      aria-labelledby="how-it-works-heading"
      className={cn("relative overflow-hidden bg-ink text-paper on-dark", className)}
    >
      <div className="flex min-h-[100svh] flex-col justify-center py-20 lg:py-0">
        <div className="section-shell">
          <p className="eyebrow text-sun">How it works</p>
          <h2 id="how-it-works-heading" className="display display-h2 mt-3 max-w-4xl">
            Three steps from idea to itinerary
          </h2>
        </div>

        <div className="relative mt-10 lg:mt-16">
          <svg
            aria-hidden="true"
            viewBox="0 0 3000 120"
            preserveAspectRatio="none"
            className="steps-route pointer-events-none absolute bottom-4 left-0 hidden h-24 w-[300vw] motion-reduce:hidden lg:block"
          >
            <path
              data-route-line
              d="M 40 70 C 420 10, 720 110, 1080 60 S 1740 10, 2100 70 S 2700 110, 2960 50"
              fill="none"
              stroke="var(--sun)"
              strokeWidth="3"
              strokeDasharray="8 10"
              strokeLinecap="round"
            />
          </svg>

          <ol
            ref={track}
            className="horizontal-steps-track flex flex-col gap-6 px-4 pb-4 sm:px-6 lg:w-max lg:flex-row lg:gap-10 lg:px-[max(1.5rem,calc((100vw-1240px)/2))] lg:pb-32"
          >
            {steps.map((step) => (
              <li
                key={step.number}
                data-step-panel
                tabIndex={0}
                onFocus={focusPanel}
                className="horizontal-steps-panel group relative flex min-h-[300px] w-full flex-col justify-between rounded-[28px] border-2 border-paper/30 bg-paper/5 p-6 outline-none transition focus-visible:border-sun lg:min-h-[340px] lg:w-[70vw] lg:max-w-[820px] lg:shrink-0 lg:p-9"
              >
                <span
                  aria-hidden="true"
                  className="display text-[clamp(4rem,10vw,9rem)] leading-none text-transparent"
                  style={{ WebkitTextStroke: "2px var(--sun)" }}
                >
                  {step.number}
                </span>
                <div>
                  <h3 className="display display-h3 text-paper">{step.title}</h3>
                  <p className="mt-3 max-w-lg text-sm leading-relaxed text-paper/75 sm:text-base">
                    {step.text}
                  </p>
                </div>
              </li>
            ))}
          </ol>

          <div
            data-train
            aria-hidden="true"
            className="steps-train pointer-events-none absolute bottom-10 left-0 hidden w-20 text-ink motion-reduce:hidden lg:block"
          >
            <Train className="h-auto w-full" />
          </div>
        </div>
      </div>
    </section>
  );
}
