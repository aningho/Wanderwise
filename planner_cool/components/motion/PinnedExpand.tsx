"use client";

import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

import { cn } from "@/lib/utils";

gsap.registerPlugin(useGSAP, ScrollTrigger);

/**
 * Pinned postcard expansion.
 *
 * The stage is full viewport; a clip-path starts as a centred postcard-sized
 * window (with a visible ink frame) and opens to full bleed while the section
 * is pinned. Only transform, opacity and clip-path are animated.
 *
 * Mobile and reduced motion never get the pin: the stage is simply shown in
 * its final state by the caller.
 */
export function PinnedExpand({
  children,
  className,
  label,
}: {
  children: React.ReactNode;
  className?: string;
  label?: string;
}) {
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add(
        "(min-width: 1024px) and (prefers-reduced-motion: no-preference)",
        () => {
          const section = root.current;
          const stageEl = stage.current;
          if (!section || !stageEl) return;

          const frame = section.querySelector<HTMLElement>("[data-expand-frame]");
          const layers = gsap.utils.toArray<HTMLElement>("[data-depth]");
          const endSun = section.querySelector<HTMLElement>("[data-sun-end]");
          const badges = gsap.utils.toArray<HTMLElement>("[data-expand-badge]");

          const timeline = gsap.timeline({
            scrollTrigger: {
              trigger: section,
              start: "top top",
              end: "+=120%",
              pin: true,
              scrub: 0.6,
              anticipatePin: 1,
              invalidateOnRefresh: true,
            },
          });

          timeline
            .fromTo(
              stageEl,
              {
                clipPath: "inset(21% 22% round 30px)",
                rotate: 2.4,
                scale: 0.97,
              },
              {
                clipPath: "inset(0% 0% round 0px)",
                rotate: 0,
                scale: 1,
                ease: "none",
              },
              0,
            )
            .fromTo(frame, { opacity: 1 }, { opacity: 0, ease: "none" }, 0.15);

          layers.forEach((layer) => {
            const depth = Number(layer.dataset.depth ?? 1);
            timeline.fromTo(
              layer,
              { yPercent: depth * 3, scale: 1.02 },
              { yPercent: depth * -4, scale: 1, ease: "none" },
              0,
            );
          });

          if (endSun) {
            timeline.fromTo(endSun, { opacity: 0 }, { opacity: 1, ease: "none" }, 0.1);
          }

          if (badges.length) {
            timeline.fromTo(
              badges,
              { y: 36, opacity: 0, scale: 0.9 },
              {
                y: 0,
                opacity: 1,
                scale: 1,
                stagger: 0.08,
                ease: "back.out(1.8)",
              },
              0.72,
            );
          }

          return () => {
            timeline.scrollTrigger?.kill();
            timeline.kill();
          };
        },
      );

      return () => media.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} aria-label={label} className={cn("relative", className)}>
      <div
        ref={stage}
        className="relative h-[100svh] w-full overflow-hidden bg-sky will-change-transform"
      >
        {children}
        <div
          data-expand-frame
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-[22%] inset-y-[21%] rounded-[30px] border-[3px] border-ink"
        />
      </div>
    </section>
  );
}
