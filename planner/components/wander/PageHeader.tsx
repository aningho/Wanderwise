import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { GlassCard, IconTile } from "@/components/wander";

/**
 * Standard header for supporting pages (Explore, Safety, About, Trips…).
 *
 * Gives every page the same eyebrow + H1 + description rhythm inside a glass
 * panel, with an optional icon tile and a slot on the right for an action.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  icon,
  actions,
  className,
  children,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  icon?: LucideIcon;
  actions?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <GlassCard className={cn("p-6 sm:p-8", className)}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          {icon ? <IconTile icon={icon} size="md" className="mb-3" /> : null}
          {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
          <h1 className="mt-2 text-[clamp(1.75rem,3.2vw,2.75rem)] font-bold leading-tight tracking-[-0.02em] text-ink">
            {title}
          </h1>
          {description ? (
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
              {description}
            </p>
          ) : null}
        </div>
        {actions ? <div className="shrink-0">{actions}</div> : null}
      </div>
      {children}
    </GlassCard>
  );
}
