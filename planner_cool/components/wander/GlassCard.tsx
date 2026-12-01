import type { ElementType, HTMLAttributes, ReactNode } from "react";

import { cn } from "@/lib/utils";

type GlassCardProps = {
  title?: ReactNode;
  description?: ReactNode;
  as?: ElementType;
  soft?: boolean;
  hover?: boolean;
  glow?: boolean;
  children?: ReactNode;
} & Omit<HTMLAttributes<HTMLElement>, "title">;

/** Flat poster card with a thick outline and a hard offset shadow. */
export function GlassCard({
  title,
  description,
  as: Tag = "div",
  soft = false,
  hover = false,
  glow = false,
  className,
  children,
  ...props
}: GlassCardProps) {
  return (
    <Tag
      className={cn(
        "relative",
        soft ? "glass-soft" : "glass",
        hover && "glass-hover",
        className,
      )}
      {...props}
    >
      {glow ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-6 -z-10 rounded-[36px] bg-coral/15 blur-2xl"
        />
      ) : null}

      {title || description ? (
        <div className="mb-3">
          {title ? (
            <h3 className="text-base font-extrabold tracking-tight text-ink">{title}</h3>
          ) : null}
          {description ? (
            <p className="mt-1 text-xs leading-relaxed text-muted">{description}</p>
          ) : null}
        </div>
      ) : null}

      {children}
    </Tag>
  );
}
