"use client";

import {
  AlertTriangle,
  CheckCircle2,
  CircleDollarSign,
  Info,
  Loader2,
  Scissors,
} from "lucide-react";

import { applyBudgetStyle, formatINR, type BudgetStyle } from "@/lib/budget";
import { BUDGET_STYLES } from "@/lib/constants";
import type { TripPlan } from "@/lib/schemas/plan";
import { cn } from "@/lib/utils";
import { CostBadge, PlanSection } from "@/components/plan/PlanSection";

const COLORS = ["#FF5A1F", "#FFC43D", "#0E5A55", "#CFE6FF", "#B83A0B", "#7A4B00", "#55605C"];

type ChartItem = {
  label: string;
  value: number;
  color: string;
};

function DonutChart({ items, total }: { items: ChartItem[]; total: number }) {
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const visible = items.filter((item) => item.value > 0);
  const segments = visible.map((item, index) => {
    const previous = visible.slice(0, index);
    const offset = previous.reduce(
      (sum, previousItem) =>
        sum + (total > 0 ? (previousItem.value / total) * circumference : 0),
      0,
    );
    const length = total > 0 ? (item.value / total) * circumference : 0;
    return { ...item, length, offset };
  });

  return (
    <div className="relative mx-auto h-44 w-44">
      <svg viewBox="0 0 120 120" className="h-44 w-44 -rotate-90" role="img" aria-label="Budget split by category">
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="rgba(23, 33, 31, 0.12)"
          strokeWidth="14"
        />
        {segments.map((segment) => (
          <circle
            key={segment.label}
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke={segment.color}
            strokeWidth="14"
            strokeDasharray={`${segment.length} ${circumference - segment.length}`}
            strokeDashoffset={-segment.offset}
            strokeLinecap="butt"
          />
        ))}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Group total</p>
          <p className="mt-0.5 text-lg font-extrabold leading-tight text-ink">
            {total > 0 ? formatINR(total) : "—"}
          </p>
          <p className="text-[10px] text-muted">incl. reserve</p>
        </div>
      </div>
    </div>
  );
}

export function BudgetSection({
  plan,
  onPlanChange,
  onQuickWhatIf,
  whatIfLoading,
  whatIfError,
}: {
  plan: TripPlan;
  onPlanChange: (plan: TripPlan) => void;
  onQuickWhatIf: (change: string) => void;
  whatIfLoading: boolean;
  whatIfError: string;
}) {
  const budget = plan.budget;
  const linesTotalGroup = budget.lines.reduce((sum, line) => sum + line.groupTotal.amount, 0);
  const reserveGroup = Math.max(0, budget.totalGroup.amount - linesTotalGroup);

  /**
   * A number is only printed when we really have one. ₹0 was being shown for a
   * category the plan simply had no data for, which reads as "this trip is
   * free". An unknown amount prints "—" instead.
   */
  const known = (amount: number | null | undefined, status?: string): boolean =>
    status !== "na" && typeof amount === "number" && amount > 0;
  const amountText = (amount: number | null | undefined, status?: string, note?: string): string =>
    known(amount, status)
      ? formatINR(amount as number)
      : note === "Calculating…"
        ? "Calculating…"
        : "—";

  const chartItems: ChartItem[] = [
    ...budget.lines.map((line, index) => ({
      label: line.category,
      value: known(line.groupTotal.amount, line.priceStatus) ? line.groupTotal.amount : 0,
      color: COLORS[index % (COLORS.length - 1)],
    })),
    { label: "Emergency reserve", value: reserveGroup, color: COLORS[COLORS.length - 1] },
  ];

  const StatusIcon =
    budget.status === "over" ? AlertTriangle : budget.status === "within" ? CheckCircle2 : Info;

  function changeStyle(style: string) {
    if (style === budget.style) return;
    onPlanChange({
      ...plan,
      budget: applyBudgetStyle(budget, style as BudgetStyle),
    });
  }

  return (
    <PlanSection
      id="budget"
      title="Budget"
      subtitle="Per-person and group estimates, with a 10% emergency reserve."
      icon={CircleDollarSign}
      action={
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide",
            budget.status === "over"
              ? "border-2 border-warning/40 bg-warning-soft text-warning"
              : budget.status === "within"
                ? "border-2 border-success/40 bg-success-soft text-success"
                : "border-2 border-ink/20 bg-paper text-muted",
          )}
        >
          <StatusIcon className="h-3 w-3" aria-hidden="true" />
          {budget.status === "over"
            ? `Over by ${formatINR(budget.overBy?.amount ?? 0)}`
            : budget.status === "within"
              ? "Within budget"
              : "No target set"}
        </span>
      }
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="field-label">Budget style</p>
          <div className="flex flex-wrap gap-1.5">
            {BUDGET_STYLES.map((style) => (
              <button
                key={style}
                type="button"
                onClick={() => changeStyle(style)}
                aria-pressed={budget.style === style}
                className={cn("chip text-[10px]", budget.style === style && "chip-active")}
              >
                {style}
              </button>
            ))}
          </div>
        </div>
        <div className="text-right text-[11px] text-muted">
          <p>
            Your budget:{" "}
            <span className="font-semibold text-ink">
              {budget.target !== null && budget.target > 0 ? formatINR(budget.target) : "not set"}
            </span>{" "}
            {budget.target !== null && budget.target > 0
              ? budget.targetMode === "per_person"
                ? "per person"
                : "total"
              : ""}
          </p>
          {budget.overBy !== null ? (
            <p className="mt-0.5 text-warning">Over by {formatINR(budget.overBy.amount)}</p>
          ) : null}
          <p className="mt-0.5">Style switch recalculates local estimates.</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[230px_1fr]">
        <div>
          <DonutChart items={chartItems} total={budget.totalGroup.amount} />
          <ul className="mt-3 space-y-1.5">
            {chartItems.map((item) => (
              <li key={item.label} className="flex items-center justify-between gap-2 text-[10px]">
                <span className="flex min-w-0 items-center gap-1.5 text-muted">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: item.color }} />
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums text-ink">
                  {item.value > 0 ? formatINR(item.value) : "—"}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="min-w-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[440px] text-left text-xs">
              <thead>
                <tr className="border-b border-border text-[10px] uppercase tracking-wide text-muted ">
                  <th scope="col" className="py-2 font-semibold">Category</th>
                  <th scope="col" className="py-2 text-right font-semibold">Per person</th>
                  <th scope="col" className="py-2 text-right font-semibold">Group total</th>
                </tr>
              </thead>
              <tbody>
                {budget.lines.map((line) => (
                  <tr key={line.category} className="border-b border-border last:border-0 ">
                    <th scope="row" className="py-2.5 pr-2 font-medium text-ink">{line.category}</th>
                    <td className="py-2.5 text-right tabular-nums text-ink">
                      <span
                        key={`${line.category}-${line.perPerson.amount}-${line.priceStatus ?? ""}`}
                        className="inline-flex items-center gap-1 motion-safe:animate-rise"
                      >
                        {amountText(line.perPerson.amount, line.priceStatus, line.note)}
                        <CostBadge kind={line.perPerson.kind} status={line.priceStatus} />
                      </span>
                    </td>
                    <td className="py-2.5 text-right tabular-nums text-muted">
                      <span
                        key={`${line.category}-${line.groupTotal.amount}-${line.priceStatus ?? ""}`}
                        className="inline-flex items-center gap-1 motion-safe:animate-rise"
                      >
                        {amountText(line.groupTotal.amount, line.priceStatus, line.note)}
                        <CostBadge kind={line.groupTotal.kind} status={line.priceStatus} />
                      </span>
                    </td>
                  </tr>
                ))}
                <tr className="border-b border-border ">
                  <th scope="row" className="py-2.5 pr-2 font-medium text-ink">Emergency reserve (10%)</th>
                  <td className="py-2.5 text-right tabular-nums text-ink">
                    <span className="inline-flex items-center gap-1">
                      {formatINR(budget.emergencyReserve.amount)}
                      <CostBadge kind="estimate" />
                    </span>
                  </td>
                  <td className="py-2.5 text-right tabular-nums text-muted">{formatINR(reserveGroup)}</td>
                </tr>
                <tr className="border-t-2 border-accent/30">
                  <th scope="row" className="py-3 pr-2 font-extrabold text-ink">Total</th>
                  <td className="py-3 text-right font-extrabold tabular-nums text-ink">
                    {amountText(budget.totalPerPerson.amount)}
                  </td>
                  <td className="py-3 text-right font-extrabold tabular-nums text-ink">
                    {amountText(budget.totalGroup.amount)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-muted">
            Costs marked &ldquo;found&rdquo; were supported by Tavily research on this run.
            Everything else is a planning estimate. The style switch changes the estimates only —
            never a real booking.
          </p>
        </div>
      </div>

      {budget.status === "over" ? (
        <div className="mt-4 rounded-2xl border-2 border-ink bg-sun/30 p-3">
          <p className="flex items-center gap-2 text-xs font-bold text-ink ">
            <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
            How to cut costs
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {budget.cutCosts.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => onQuickWhatIf(suggestion)}
                disabled={whatIfLoading}
                className="chip text-[10px] disabled:opacity-50"
              >
                {whatIfLoading ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> : null}
                {suggestion}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-ink/80">
            You can also pick a cheaper stay tier, fewer paid attractions, or a different
            transport mode. The plan already uses the cheapest listed option that fits its share
            of your budget.
          </p>
          {whatIfError ? (
            <p role="alert" className="mt-2 flex items-start gap-1.5 text-[10px] text-ink ">
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
              {whatIfError}
            </p>
          ) : null}
        </div>
      ) : null}
    </PlanSection>
  );
}
