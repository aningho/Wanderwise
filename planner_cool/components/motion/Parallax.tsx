"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";

import { MEDIA } from "@/lib/motion";

/**
 * Pointer parallax for illustration layers. Desktop fine pointers only, and
 * capped by the `strength` prop so it never becomes seasickness.
 */
export function Parallax({
  children,
  strength = 14,
  className,
}: {
  children: React.ReactNode;
  strength?: number;
  className?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const rootEl = root.current;
    const innerEl = inner.current;
    if (!rootEl || !innerEl) return;
    if (!window.matchMedia(MEDIA.finePointer).matches) return;
    if (window.matchMedia(MEDIA.reduced).matches) return;

    const xTo = gsap.quickTo(innerEl, "x", { duration: 0.7, ease: "power3" });
    const yTo = gsap.quickTo(innerEl, "y", { duration: 0.7, ease: "power3" });

    function onMove(event: PointerEvent) {
      const rect = rootEl!.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      xTo(x * strength * 2);
      yTo(y * strength * 2);
    }

    function onLeave() {
      xTo(0);
      yTo(0);
    }

    rootEl.addEventListener("pointermove", onMove);
    rootEl.addEventListener("pointerleave", onLeave);
    return () => {
      rootEl.removeEventListener("pointermove", onMove);
      rootEl.removeEventListener("pointerleave", onLeave);
      gsap.killTweensOf(innerEl);
    };
  }, [strength]);

  return (
    <div ref={root} className={className}>
      <div ref={inner} data-parallax>
        {children}
      </div>
    </div>
  );
}
