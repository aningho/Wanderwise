import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * 40px rounded tile with a soft violet-to-sky gradient and a violet lucide
 * icon. Purely presentational; the icon is hidden from screen readers because
 * the adjacent text always carries the meaning.
 */
export function IconTile({
  icon: Icon,
  size = "md",
  className,
}: {
  icon: LucideIcon;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const sizes = {
    sm: "h-8 w-8 rounded-lg",
    md: "h-10 w-10 rounded-xl",
    lg: "h-12 w-12 rounded-2xl",
  } as const;

  const icons = {
    sm: "h-4 w-4",
    md: "h-5 w-5",
    lg: "h-6 w-6",
  } as const;

  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center bg-gradient-to-br from-accent-soft via-white to-sky-100 text-primary ring-1 ring-inset ring-white/70",
        sizes[size],
        className,
      )}
    >
      <Icon className={icons[size]} strokeWidth={1.75} aria-hidden="true" />
    </span>
  );
}
