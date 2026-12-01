"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { Plane } from "lucide-react";

import { MEDIA } from "@/lib/motion";

/** Dotted flight path on the right edge, home and about only. Desktop only. */
export function ScrollProgress() {
  const pathname = usePathname();
  const plane = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);

  const relevant = pathname === "/" || pathname === "/about";

  useEffect(() => {
    if (!relevant) return;
    if (!window.matchMedia(MEDIA.desktop).matches) return;
    if (window.matchMedia(MEDIA.reduced).matches) return;
    const planeEl = plane.current;
    const railEl = rail.current;
    if (!planeEl || !railEl) return;

    let frame = 0;
    function update() {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const progress = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      const distance = railEl!.clientHeight - 34;
      planeEl!.style.transform = `translateY(${progress * distance}px) rotate(90deg)`;
    }
    function onScroll() {
      if (frame) return;
      frame = window.requestAnimationFrame(update);
    }

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [relevant]);

  if (!relevant) return null;

  return (
    <div
      aria-hidden="true"
      className="scroll-progress no-print pointer-events-none fixed right-5 top-1/2 z-40 hidden -translate-y-1/2 motion-reduce:hidden lg:block"
    >
      <div ref={rail} className="relative h-[48svh] w-8">
        <svg viewBox="0 0 20 400" preserveAspectRatio="none" className="h-full w-full">
          <path
            d="M10 0 V 400"
            fill="none"
            stroke="#17211F"
            strokeWidth="2"
            strokeDasharray="2 9"
            strokeLinecap="round"
            opacity="0.5"
          />
        </svg>
        <div ref={plane} className="absolute left-1/2 top-0 -translate-x-1/2 text-ember">
          <Plane className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
