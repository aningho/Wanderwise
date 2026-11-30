"use client";

import { AnimatePresence, motion } from "motion/react";
import { Check } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

type ChipProps = {
  label: string;
  selected?: boolean;
  disabled?: boolean;
  icon?: LucideIcon;
  count?: number;
  onClick?: () => void;
  className?: string;
  /** Render as a non-interactive tag instead of a button. */
  asTag?: boolean;
};

/**
 * A pill you can select. When selected, the icon cross-fades to a check with a
 * small spring, matching the chip/toggle motion in the design tokens.
 *
 * The button keeps `aria-pressed`, so screen readers announce the state.
 */
export function Chip({
  label,
  selected = false,
  disabled = false,
  icon: Icon,
  count,
  onClick,
  className,
  asTag = false,
}: ChipProps) {
  const content = (
    <>
      <span className="relative grid h-3.5 w-3.5 place-items-center" aria-hidden="true">
        <AnimatePresence initial={false} mode="wait">
          {selected ? (
            <motion.span
              key="check"
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.5, opacity: 0 }}
              transition={{ type: "spring", stiffness: 500, damping: 30 }}
              className="absolute inset-0 grid place-items-center"
            >
              <Check className="h-3.5 w-3.5" />
            </motion.span>
          ) : Icon ? (
            <motion.span
              key="icon"
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="absolute inset-0 grid place-items-center"
            >
              <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
            </motion.span>
          ) : null}
        </AnimatePresence>
      </span>
      <span>{label}</span>
      {typeof count === "number" ? (
        <span
          className={cn(
            "ml-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
            selected ? "bg-white/25 text-primary-foreground" : "bg-accent-soft text-primary",
          )}
        >
          {count}
        </span>
      ) : null}
    </>
  );

  if (asTag) {
    return <span className={cn("chip pointer-events-none", className)}>{content}</span>;
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      className={cn("chip", selected && "chip-active", className)}
    >
      {content}
    </button>
  );
}
