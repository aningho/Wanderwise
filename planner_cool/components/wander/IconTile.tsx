import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

/** Flat sun tile with an ink outline. The icon is decorative. */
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
        "grid shrink-0 place-items-center border-2 border-ink bg-sun text-ink",
        sizes[size],
        className,
      )}
    >
      <Icon className={icons[size]} strokeWidth={2} aria-hidden="true" />
    </span>
  );
}
