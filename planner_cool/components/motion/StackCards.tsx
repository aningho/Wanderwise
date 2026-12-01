"use client";

import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

import { cn } from "@/lib/utils";

gsap.registerPlugin(useGSAP, ScrollTrigger);

/**
 * Sticky feature stack. Cards are normal document flow items; the CSS in
 * globals.css makes them sticky only on tall desktops with motion enabled.
 * As the next card arrives, the previous one scales down and tilts.
 */
export function StackCards({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add(
        "(min-width: 1024px) and (min-height: 760px) and (prefers-reduced-motion: no-preference)",
        () => {
          const scope = root.current;
          if (!scope) return;
          const cards = gsap.utils.toArray<HTMLElement>("[data-stack-card]", scope);
          const triggers: ScrollTrigger[] = [];

          cards.forEach((card, index) => {
            card.style.zIndex = String(index + 1);

            if (index > 0) {
              const previous = cards[index - 1];
              const tween = gsap.to(previous, {
                scale: 0.94,
                rotate: index % 2 === 0 ? 1.4 : -1.4,
                transformOrigin: "top center",
                ease: "none",
                paused: true,
              });
              const trigger = ScrollTrigger.create({
                trigger: card,
                start: "top 32%",
                end: "top 12%",
                scrub: 0.6,
                animation: tween,
                invalidateOnRefresh: true,
              });
              triggers.push(trigger);
            }

            const popItems = gsap.utils.toArray<HTMLElement>("[data-pop]", card);
            const growItems = gsap.utils.toArray<HTMLElement>("[data-grow]", card);
            const stampItems = gsap.utils.toArray<HTMLElement>("[data-stamp-in]", card);

            if (popItems.length || growItems.length || stampItems.length) {
              const enter = ScrollTrigger.create({
                trigger: card,
                start: "top 72%",
                once: true,
                onEnter: () => {
                  if (popItems.length) {
                    gsap.from(popItems, {
                      y: 18,
                      opacity: 0,
                      duration: 0.6,
                      stagger: 0.07,
                      ease: "expo.out",
                    });
                  }
                  if (growItems.length) {
                    gsap.fromTo(
                      growItems,
                      { scaleX: 0, transformOrigin: "left center" },
                      {
                        scaleX: 1,
                        duration: 0.8,
                        stagger: 0.09,
                        ease: "expo.out",
                      },
                    );
                  }
                  if (stampItems.length) {
                    gsap.from(stampItems, {
                      scale: 1.5,
                      opacity: 0,
                      rotate: -6,
                      duration: 0.5,
                      stagger: 0.1,
                      ease: "back.out(1.8)",
                    });
                  }
                },
              });
              triggers.push(enter);
            }
          });

          return () => {
            triggers.forEach((trigger) => trigger.kill());
            gsap.set(cards, { clearProps: "transform,zIndex" });
          };
        },
      );

      return () => media.revert();
    },
    { scope: root },
  );

  return (
    <div ref={root} className={cn("relative", className)}>
      {children}
    </div>
  );
}
