import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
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
    <section
      id={id}
      className={cn("glass scroll-mt-28 p-5 motion-safe:animate-rise print-break", className)}
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border-2 border-ink bg-sun text-ink">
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
  status,
}: {
  kind: "verified" | "estimate";
  status?: "found" | "estimate" | "na";
}) {
  const effective = status ?? (kind === "verified" ? "found" : "estimate");
  return (
    <span
      title={
        effective === "found"
          ? "Supported by Tavily research on this run"
          : effective === "estimate"
            ? "A planning estimate, not a live quote"
            : "No live price was found for this item"
      }
      className={cn(
        "inline-flex shrink-0 rounded-full border-2 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide",
        effective === "found"
          ? "border-success/40 bg-success-soft text-success"
          : effective === "estimate"
            ? "border-ink/40 bg-sun text-ink"
            : "border-ink/20 bg-paper text-muted",
      )}
    >
      {effective === "found" ? "found" : effective === "estimate" ? "estimate" : "NA"}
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
              tone === "warning" ? "bg-coral" : "bg-ember/70",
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
              className="inline-flex items-start gap-1.5 text-[11px] leading-relaxed text-muted underline-offset-2 hover:text-ember hover:underline"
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
