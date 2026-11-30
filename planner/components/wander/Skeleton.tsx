import { cn } from "@/lib/utils";

/**
 * Shimmer placeholder for loading states.
 * The shimmer is decorative, so it is hidden from assistive tech; callers pass
 * a real `aria-label` or visible "Loading" text alongside it.
 */
export function Skeleton({
  className,
  rounded = "xl",
}: {
  className?: string;
  rounded?: "sm" | "md" | "lg" | "xl" | "full";
}) {
  const radius = {
    sm: "rounded-sm",
    md: "rounded-md",
    lg: "rounded-lg",
    xl: "rounded-xl",
    full: "rounded-full",
  } as const;

  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative overflow-hidden bg-accent-soft/70",
        radius[rounded],
        className,
      )}
    >
      <span className="shimmer absolute inset-0" />
    </div>
  );
}
