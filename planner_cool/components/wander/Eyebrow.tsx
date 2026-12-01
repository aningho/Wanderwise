import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Small paper sticker with a live dot, used above page headings. */
export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex min-h-[36px] items-center gap-2 rounded-full border-2 border-ink bg-card px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-ink shadow-[3px_3px_0_var(--ink)]",
        className,
      )}
    >
      <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
        <span className="absolute inline-flex h-full w-full rounded-full bg-coral opacity-60 motion-safe:animate-ping" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full border border-ink bg-coral" />
      </span>
      {children}
    </span>
  );
}
