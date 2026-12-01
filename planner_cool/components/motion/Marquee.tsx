"use client";

import { useEffect, useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";

import { cn } from "@/lib/utils";

export function Marquee({
  items,
  className,
  itemClassName,
  reverse = false,
  duration = 30,
  paused = false,
  label = "Ticker",
}: {
  items: readonly string[];
  className?: string;
  itemClassName?: string;
  reverse?: boolean;
  duration?: number;
  paused?: boolean;
  label?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(paused);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const trackEl = track.current;
        if (!trackEl) return;

        gsap.set(trackEl, { xPercent: reverse ? -50 : 0 });
        const tween = gsap.to(trackEl, {
          xPercent: reverse ? 0 : -50,
          duration,
          ease: "none",
          repeat: -1,
        });

        // Scroll velocity speeds the band up and flips its direction.
        let lastY = window.scrollY;
        let velocity = 0;
        let settle = 0;

        function onScroll() {
          const y = window.scrollY;
          velocity = y - lastY;
          lastY = y;
          window.clearTimeout(settle);
          settle = window.setTimeout(() => {
            velocity = 0;
          }, 120);
        }

        function tick() {
          if (pausedRef.current) {
            tween.timeScale(0);
            return;
          }
          const boost = Math.min(4, 1 + Math.abs(velocity) * 0.09);
          tween.timeScale(velocity < -1 ? -boost : boost);
        }

        window.addEventListener("scroll", onScroll, { passive: true });
        gsap.ticker.add(tick);

        return () => {
          window.removeEventListener("scroll", onScroll);
          window.clearTimeout(settle);
          gsap.ticker.remove(tick);
          tween.kill();
        };
      });

      return () => media.revert();
    },
    { scope: root, dependencies: [items, reverse, duration] },
  );

  const row = (copy: number) => (
    <ul
      className="flex shrink-0 items-center gap-3 pr-3"
      aria-hidden={copy === 1 ? "true" : undefined}
    >
      {items.map((item) => (
        <li key={`${copy}-${item}`} className={cn("flex shrink-0 items-center gap-3", itemClassName)}>
          <span className="whitespace-nowrap">{item}</span>
          <span aria-hidden="true" className="text-[0.7em] opacity-70">
            ✦
          </span>
        </li>
      ))}
    </ul>
  );

  return (
    <div
      ref={root}
      role="group"
      aria-label={label}
      className={cn("overflow-hidden", className)}
    >
      <div ref={track} className="marquee-track">
        {row(0)}
        {row(1)}
      </div>
    </div>
  );
}
