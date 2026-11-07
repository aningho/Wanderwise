import type { ReactNode } from "react";
import { CheckCircle2, ExternalLink, Info, MinusCircle } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { safeHttpUrl, sourceHost } from "@/lib/format";
import type { Source } from "@/lib/schemas/plan";
import { cn } from "@/lib/utils";

export function PlanSection({
  id,
  title,
  subtitle,
  icon: Icon,
  action,
  children,
  className,
}: {
  id: string;
  title: string;
  subtitle?: string;
  icon: LucideIcon;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section id={id} className={cn("glass scroll-mt-28 p-5 print-break", className)}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-ink">{title}</h2>
            {subtitle ? <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{subtitle}</p> : null}
          </div>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function CostBadge({
  kind,
}: {
  kind: "verified" | "estimate" | "found" | "na";
}) {
  const status = kind === "verified" || kind === "found" ? "found" : kind;
  const Icon = status === "found" ? CheckCircle2 : status === "estimate" ? Info : MinusCircle;
  const label = status === "found" ? "found" : status === "estimate" ? "est." : "NA";
  const title =
    status === "found"
      ? "A live value supported by Tavily research"
      : status === "estimate"
        ? "A planning estimate, not a live quote"
        : "Not found in live sources";

  return (
    <span
      title={title}
      className={cn(
        "inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide",
        status === "found"
          ? "bg-emerald-100 text-emerald-800"
          : status === "estimate"
            ? "bg-amber-100 text-amber-800"
            : "bg-white/70 text-muted",
      )}
    >
      <Icon className="h-2.5 w-2.5" aria-hidden="true" />
      {label}
    </span>
  );
}

export function InfoList({
  items,
  tone = "default",
}: {
  items: string[];
  tone?: "default" | "warning";
}) {
  if (!items.length) {
    return <p className="text-xs text-muted">No specific notes were returned.</p>;
  }
  return (
    <ul className="space-y-1.5">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2 text-xs leading-relaxed text-muted">
          <span
            className={cn(
              "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full",
              tone === "warning" ? "bg-amber-500" : "bg-accent/70",
            )}
          />
          {item}
        </li>
      ))}
    </ul>
  );
}

export function SourceList({
  sources,
  emptyText = "No source links were returned. Confirm current details before booking.",
}: {
  sources: Source[];
  emptyText?: string;
}) {
  const unique = sources.filter(
    (source, index, list) => list.findIndex((item) => item.url === source.url) === index,
  );

  if (!unique.length) {
    return <p className="text-[11px] text-muted">{emptyText}</p>;
  }

  return (
    <ul className="grid gap-1.5 sm:grid-cols-2">
      {unique.map((source) => {
        const url = safeHttpUrl(source.url);
        if (!url) return null;
        return (
          <li key={url}>
            <a
              href={url}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-start gap-1.5 text-[11px] leading-relaxed text-muted underline-offset-2 hover:text-accent hover:underline"
            >
              <ExternalLink className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
              <span>
                {source.title} <span className="text-muted/70">· {sourceHost(url)}</span>
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
