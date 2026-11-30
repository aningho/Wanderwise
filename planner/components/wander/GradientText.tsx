"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";

/**
 * Violet gradient text with an optional hand-drawn underline.
 *
 * The underline is an SVG path whose `pathLength` animates from 0 to 1, so it
 * looks like it is being drawn. With reduced motion the path is simply shown
 * at full length.
 */
export function GradientText({
  children,
  underline = false,
  className,
}: {
  children: ReactNode;
  underline?: boolean;
  className?: string;
}) {
  const reduced = useReducedMotion();

  return (
    <span className={cn("relative inline-block", className)}>
      <span className="bg-gradient-to-br from-primary via-accent-strong to-violet-500 bg-clip-text text-transparent">
        {children}
      </span>
      {underline ? (
        <svg
          aria-hidden="true"
          viewBox="0 0 150 16"
          preserveAspectRatio="none"
          className="absolute -bottom-2 left-0 h-3 w-full overflow-visible text-primary"
        >
          <motion.path
            d="M4 12 C 34 3, 84 3, 146 9"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            initial={reduced ? false : { pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={
              reduced
                ? { duration: 0 }
                : { duration: 0.9, delay: 0.35, ease: [0.22, 1, 0.36, 1] }
            }
          />
        </svg>
      ) : null}
    </span>
  );
}
