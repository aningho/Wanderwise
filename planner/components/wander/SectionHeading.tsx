import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Eyebrow + H2 + supporting text, used by every home section.
 * `align="center"` centres the block for full-width sections.
 *
 * The heading id is passed in so each section can be labelled with
 * aria-labelledby.
 */
export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "left",
  headingId,
  level = 2,
  className,
  children,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  align?: "left" | "center";
  headingId?: string;
  level?: 1 | 2 | 3;
  className?: string;
  children?: ReactNode;
}) {
  const Heading = `h${level}` as const;

  const headingClass =
    level === 1
      ? "text-[clamp(2.75rem,6vw,5rem)] font-extrabold leading-[1.05] tracking-[-0.03em] text-ink"
      : level === 2
        ? "text-[clamp(1.75rem,3.2vw,2.75rem)] font-bold leading-tight tracking-[-0.02em] text-ink"
        : "text-xl font-bold tracking-tight text-ink";

  return (
    <div
      className={cn(
        align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-2xl",
        className,
      )}
    >
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <Heading id={headingId} className={cn(headingClass, eyebrow && "mt-2")}>
        {title}
      </Heading>
      {description ? (
        <p className="mt-3 text-base leading-relaxed text-muted">{description}</p>
      ) : null}
      {children}
    </div>
  );
}
