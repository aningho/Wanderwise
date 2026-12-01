"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";

import { MEDIA } from "@/lib/motion";

/**
 * Desktop-only custom cursor label. The native cursor stays visible. It only
 * appears over elements that opt in with data-cursor="Label", never over forms.
 * On touch or reduced-motion it simply stays invisible.
 */
export function CursorLabel() {
  const label = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!window.matchMedia(MEDIA.finePointer).matches) return;
    if (window.matchMedia(MEDIA.reduced).matches) return;
    const node = label.current;
    if (!node) return;

    const xTo = gsap.quickTo(node, "x", { duration: 0.35, ease: "power3" });
    const yTo = gsap.quickTo(node, "y", { duration: 0.35, ease: "power3" });

    const el = node;

    function onMove(event: PointerEvent) {
      const target = (event.target as HTMLElement | null)?.closest<HTMLElement>("[data-cursor]");
      if (!target) {
        gsap.to(node, { opacity: 0, scale: 0.8, duration: 0.18, overwrite: true });
        return;
      }
      const text = target.dataset.cursor || "Open";
      if (el.textContent !== text) el.textContent = text;
      xTo(event.clientX + 18);
      yTo(event.clientY + 18);
      gsap.to(node, { opacity: 1, scale: 1, duration: 0.2, overwrite: true });
    }

    function onLeave() {
      gsap.to(node, { opacity: 0, scale: 0.8, duration: 0.18, overwrite: true });
    }

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerout", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerout", onLeave);
      gsap.killTweensOf(node);
    };
  }, []);

  return (
    <div
      ref={label}
      aria-hidden="true"
      className="no-print pointer-events-none fixed left-0 top-0 z-[110] rounded-full border-2 border-ink bg-sun px-3 py-1 text-[11px] font-bold text-ink opacity-0 shadow-hard-sm"
    />
  );
}
