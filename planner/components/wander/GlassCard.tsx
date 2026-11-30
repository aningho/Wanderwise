import type { ElementType, HTMLAttributes, ReactNode } from "react";

import { cn } from "@/lib/utils";

type GlassCardProps = {
  /** Optional heading row rendered above the children. */
  title?: ReactNode;
  description?: ReactNode;
  /** Render as a different element, e.g. "article" or "section". */
  as?: ElementType;
  /** Lighter tint for nested cards. */
  soft?: boolean;
  /** Lift + violet border + stronger shadow on hover. */
  hover?: boolean;
  /** Soft violet glow behind the card. */
  glow?: boolean;
  children?: ReactNode;
} & Omit<HTMLAttributes<HTMLElement>, "title">;

/**
 * The one glass surface used across WanderWise.
 *
 * `soft` is the quieter variant for cards nested inside another glass panel.
 * `hover` only adds a transition and hover state, so it is safe on non-links
 * too, but it makes the most sense on clickable cards.
 */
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
          className="pointer-events-none absolute -inset-6 -z-10 rounded-[36px] bg-primary/10 blur-2xl"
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
