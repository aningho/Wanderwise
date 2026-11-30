"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";

/**
 * Small glass badge that floats up and down forever.
 *
 * `phase` offsets the animation so two badges never move in sync. Reduced
 * motion renders it completely still. Decorative badges should pass
 * `aria-hidden` from the parent; anything meaningful gets real text.
 */
export function FloatingBadge({
  children,
  className,
  phase = 0,
  duration = 7,
}: {
  children: ReactNode;
  className?: string;
  /** Seconds of negative delay, to desynchronise multiple badges. */
  phase?: number;
  duration?: number;
}) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      animate={reduced ? undefined : { y: [0, -8, 0] }}
      transition={
        reduced
          ? undefined
          : {
              duration,
              delay: -phase,
              repeat: Infinity,
              ease: "easeInOut",
            }
      }
      className={cn(
        "glass flex items-center gap-2 px-3 py-2 shadow-lift",
        className,
      )}
    >
      {children}
    </motion.div>
  );
}
