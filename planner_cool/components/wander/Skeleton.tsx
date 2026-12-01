import { cn } from "@/lib/utils";

/** Shimmer placeholder. Decorative, callers supply the accessible label. */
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
        "relative overflow-hidden border-2 border-ink/10 bg-accent-soft/70",
        radius[rounded],
        className,
      )}
    >
      <span className="shimmer absolute inset-0" />
    </div>
  );
}
