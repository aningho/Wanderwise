"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import gsap from "gsap";

import { MEDIA } from "@/lib/motion";

/**
 * A quick coral wipe on each navigation. It never intercepts clicks and never
 * remounts providers; it only covers the new page for ~550ms.
 */
export function PageTransition() {
  const pathname = usePathname();
  const overlay = useRef<HTMLDivElement>(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const element = overlay.current;
    if (!element) return;
    if (window.matchMedia(MEDIA.reduced).matches) return;

    const timeline = gsap.timeline();
    timeline
      .set(element, { clipPath: "inset(0% 0% 0% 0%)" })
      .to(element, {
        clipPath: "inset(0% 0% 100% 0%)",
        duration: 0.55,
        ease: "expo.inOut",
      });

    return () => {
      timeline.kill();
    };
  }, [pathname]);

  return (
    <div
      ref={overlay}
      aria-hidden="true"
      className="no-print pointer-events-none fixed inset-0 z-[120] border-b-4 border-ink bg-coral"
      style={{ clipPath: "inset(0% 0% 100% 0%)" }}
    />
  );
}
