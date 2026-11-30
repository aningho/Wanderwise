import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Small glass pill with a softly pulsing dot, used above the hero heading.
 *
 * The ping ring is decorative and disabled under reduced motion by the global
 * media query in globals.css. The text itself is normal content.
 */
export function Eyebrow({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-full border border-white/80 bg-white/60 px-3.5 py-1.5 text-xs font-semibold text-primary shadow-sm backdrop-blur-md",
        className,
      )}
    >
      <span className="relative flex h-2 w-2" aria-hidden="true">
        <span className="absolute inline-flex h-full w-full rounded-full bg-primary opacity-50 motion-safe:animate-ping" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
      </span>
      {children}
    </span>
  );
}
