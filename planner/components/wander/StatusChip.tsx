import {
  AlertTriangle,
  CircleAlert,
  CircleCheck,
  Info,
  Minus,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

type Status = "success" | "warning" | "danger" | "info" | "neutral";

const styles: Record<Status, string> = {
  success: "border-emerald-200 bg-emerald-50 text-emerald-700",
  warning: "border-amber-200 bg-amber-50 text-amber-700",
  danger: "border-rose-200 bg-rose-50 text-rose-700",
  info: "border-sky-200 bg-sky-50 text-sky-700",
  neutral: "border-border bg-white/60 text-muted",
};

const icons: Record<Status, LucideIcon> = {
  success: CircleCheck,
  warning: AlertTriangle,
  danger: CircleAlert,
  info: Info,
  neutral: Minus,
};

/**
 * Status pill. Colour is never the only signal: every variant ships an icon
 * and a text label, which is the WCAG-friendly pattern used across the app.
 */
export function StatusChip({
  status = "neutral",
  children,
  className,
}: {
  status?: Status;
  children: React.ReactNode;
  className?: string;
}) {
  const Icon = icons[status];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold",
        styles[status],
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      {children}
    </span>
  );
}
