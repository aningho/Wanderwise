import type { CSSProperties, ReactNode } from "react";

import { cn } from "@/lib/utils";

type RotateStyle = CSSProperties & { "--sticker-rotate"?: string };

/** Decorative sticker. Aria-hidden by default; pass decorative={false} to keep the text. */
export function Sticker({
  children,
  rotate = -4,
  tone = "sun",
  className,
  decorative = true,
}: {
  children: ReactNode;
  rotate?: number;
  tone?: "sun" | "coral" | "paper" | "sky" | "ink";
  className?: string;
  decorative?: boolean;
}) {
  const toneClass =
    tone === "coral"
      ? "sticker-coral"
      : tone === "paper"
        ? "sticker-paper"
        : tone === "sky"
          ? "sticker-sky"
          : tone === "ink"
            ? "sticker-ink"
            : "";

  return (
    <span
      aria-hidden={decorative ? "true" : undefined}
      className={cn("sticker", toneClass, className)}
      style={{ "--sticker-rotate": `${rotate}deg` } as RotateStyle}
    >
      {children}
    </span>
  );
}
