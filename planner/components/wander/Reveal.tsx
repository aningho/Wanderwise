"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";

type RevealProps = {
  children: ReactNode;
  /** Seconds to wait before this item starts. Use with `stagger`. */
  delay?: number;
  /** Adds an index-based delay: `index * stagger` seconds. */
  index?: number;
  stagger?: number;
  /** Rise distance in pixels. Set 0 for a pure fade. */
  y?: number;
  className?: string;
  /** Render as a different element (motion.div by default). */
  as?: "div" | "li" | "section" | "span";
};

/**
 * Fade-and-rise on scroll, once.
 *
 * `whileInView` with `once: true` runs a single time, then stops observing, so
 * there is no ongoing cost. With reduced motion it renders as plain content
 * with no transform, only a short fade.
 *
 * Every instance carries `data-reveal`. app/layout.tsx includes a <noscript>
 * rule that forces those elements visible, so readers without JavaScript see
 * the full page instead of empty space.
 */
export function Reveal({
  children,
  delay = 0,
  index,
  stagger = 0.06,
  y = 16,
  className,
  as = "div",
}: RevealProps) {
  const reduced = useReducedMotion();
  const start = delay + (index ?? 0) * stagger;
  const MotionTag = motion[as];

  return (
    <MotionTag
      data-reveal=""
      className={cn(className)}
      initial={reduced ? { opacity: 0 } : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{
        duration: reduced ? 0.2 : 0.6,
        delay: reduced ? 0 : start,
        ease: [0.22, 1, 0.36, 1],
      }}
    >
      {children}
    </MotionTag>
  );
}
