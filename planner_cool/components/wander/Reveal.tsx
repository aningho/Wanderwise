"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";

type RevealProps = {
  children: ReactNode;
  delay?: number;
  index?: number;
  stagger?: number;
  y?: number;
  className?: string;
  as?: "div" | "li" | "section" | "span";
};

/**
 * Fade-and-rise on scroll, once. The <noscript> rule in app/layout.tsx makes
 * every [data-reveal] visible if JavaScript never runs.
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
