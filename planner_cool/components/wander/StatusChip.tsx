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
  success: "border-success/40 bg-success-soft text-success",
  warning: "border-warning/40 bg-warning-soft text-warning",
  danger: "border-danger/40 bg-danger-soft text-danger",
  info: "border-ink/30 bg-sky text-ink",
  neutral: "border-border bg-card text-muted",
};

const icons: Record<Status, LucideIcon> = {
  success: CircleCheck,
  warning: AlertTriangle,
  danger: CircleAlert,
  info: Info,
  neutral: Minus,
};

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
        "inline-flex items-center gap-1.5 rounded-full border-2 px-2.5 py-1 text-[11px] font-semibold",
        styles[status],
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
      {children}
    </span>
  );
}
