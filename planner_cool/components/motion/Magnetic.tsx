"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";

import { MEDIA } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** A small magnetic pull for round CTAs. Keyboard focus is untouched. */
export function Magnetic({
  children,
  strength = 10,
  className,
}: {
  children: React.ReactNode;
  strength?: number;
  className?: string;
}) {
  const root = useRef<HTMLSpanElement>(null);
  const inner = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const rootEl = root.current;
    const innerEl = inner.current;
    if (!rootEl || !innerEl) return;
    if (!window.matchMedia(MEDIA.finePointer).matches) return;
    if (window.matchMedia(MEDIA.reduced).matches) return;

    const xTo = gsap.quickTo(innerEl, "x", { duration: 0.45, ease: "power3" });
    const yTo = gsap.quickTo(innerEl, "y", { duration: 0.45, ease: "power3" });

    function onMove(event: PointerEvent) {
      const rect = rootEl!.getBoundingClientRect();
      xTo(((event.clientX - rect.left) / rect.width - 0.5) * strength * 2);
      yTo(((event.clientY - rect.top) / rect.height - 0.5) * strength * 2);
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
    <span ref={root} className={cn("inline-block", className)}>
      <span ref={inner} className="inline-block">
        {children}
      </span>
    </span>
  );
}
