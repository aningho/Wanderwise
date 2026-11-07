"use client";

import {
  AlertTriangle,
  CheckCircle2,
  CircleDollarSign,
  Info,
  Loader2,
  Scissors,
  ShieldCheck,
} from "lucide-react";

import { applyBudgetStyle, formatINR, type BudgetStyle } from "@/lib/budget";
import { calculateBudget } from "@/lib/budgetEngine";
import { BUDGET_STYLES } from "@/lib/constants";
import type { TripPlan } from "@/lib/schemas/plan";
import { cn } from "@/lib/utils";
import { CostBadge, PlanSection } from "@/components/plan/PlanSection";

const COLORS = ["#5b4bff", "#8b7cff", "#38bdf8", "#34d399", "#fbbf24", "#fb7185", "#64748b"];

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
          stroke="rgba(124, 104, 255, 0.12)"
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
          <p className="mt-0.5 text-lg font-extrabold leading-tight text-ink">{formatINR(total)}</p>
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
  strictBudget = false,
  onRaiseBudget,
}: {
  plan: TripPlan;
  onPlanChange: (plan: TripPlan) => void;
  onQuickWhatIf: (change: string) => void;
  whatIfLoading: boolean;
  whatIfError: string;
  strictBudget?: boolean;
  onRaiseBudget?: () => void;
}) {
  const budget = plan.budget;
  const strictSummary = calculateBudget(plan, { strict: strictBudget });
  const strictUsed = strictSummary.targetMode === "per_person"
    ? strictSummary.totalPerPerson
    : strictSummary.totalGroup;
  const strictCap = strictSummary.cap;
  const strictPercent =
    strictCap && strictCap > 0 ? Math.min(100, Math.round((strictUsed / strictCap) * 100)) : 0;
  const linesTotalGroup = budget.lines.reduce((sum, line) => sum + line.groupTotal.amount, 0);
  const reserveGroup = Math.max(0, budget.totalGroup.amount - linesTotalGroup);
  const displayLines = strictBudget ? strictSummary.lines : budget.lines;
  const displayReserveGroup = strictBudget ? strictSummary.reserveGroup : reserveGroup;
  const displayReservePerPerson = strictBudget
    ? strictSummary.reservePerPerson
    : budget.emergencyReserve.amount;
  const displayTotalGroup = strictBudget
    ? strictSummary.totalGroup
    : budget.totalGroup.amount;
  const displayTotalPerPerson = strictBudget
    ? strictSummary.totalPerPerson
    : budget.totalPerPerson.amount;
  const chartItems: ChartItem[] = [
    ...displayLines.map((line, index) => ({
      label: line.category,
      value: line.groupTotal.amount,
      color: COLORS[index % (COLORS.length - 1)],
    })),
    { label: "Emergency reserve", value: displayReserveGroup, color: COLORS[COLORS.length - 1] },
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
      subtitle={`Per-person and group estimates, with a ${strictBudget ? "5" : "10"}% emergency reserve.`}
      icon={CircleDollarSign}
      action={
        strictBudget ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-800">
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            Strict budget
          </span>
        ) : (
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide",
              budget.status === "over"
                ? "bg-rose-100 text-rose-700"
                : budget.status === "within"
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-white/60 text-muted",
            )}
          >
            <StatusIcon className="h-3 w-3" aria-hidden="true" />
            {budget.status === "over"
              ? `Over by ${formatINR(budget.overBy?.amount ?? 0)}`
              : budget.status === "within"
                ? "Within budget"
                : "No target set"}
          </span>
        )
      }
    >
      {strictBudget ? (
        <div className="rounded-2xl border border-emerald-300/60 bg-emerald-50/70 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Strict budget ✓
            </p>
            <p className="text-[10px] font-semibold text-emerald-900">
              {strictCap
                ? `${formatINR(strictUsed)} of ${formatINR(strictCap)} used${
                    strictSummary.remaining !== null
                      ? `, ${formatINR(Math.max(0, strictSummary.remaining))} left`
                      : ""
                  }`
                : "Enter a budget to use strict budget"}
            </p>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/80">
            <div
              className={cn(
                "h-full rounded-full transition-all",
                strictSummary.status === "over" ? "bg-rose-500" : "bg-emerald-500",
              )}
              style={{ width: `${strictPercent}%` }}
            />
          </div>
          {strictSummary.status === "over" ? (
            <div className="mt-2 rounded-xl border border-rose-200/70 bg-white/70 p-2.5 text-[10px] leading-relaxed text-rose-800">
              We couldn&apos;t fit this trip into{" "}
              {strictCap ? formatINR(strictCap) : "the budget"}. The lowest we could get with
              current choices is {formatINR(strictUsed)}. Try removing a stop/day, choosing a
              closer destination, or raising the budget.
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {["Remove one stop or day", "Pick a closer destination"].map((fix) => (
                  <button
                    key={fix}
                    type="button"
                    onClick={() => onQuickWhatIf(fix)}
                    disabled={whatIfLoading}
                    className="chip text-[9px] disabled:opacity-50"
                  >
                    {fix}
                  </button>
                ))}
                {onRaiseBudget ? (
                  <button
                    type="button"
                    onClick={onRaiseBudget}
                    className="chip text-[9px]"
                  >
                    Raise the budget to {formatINR(strictUsed)}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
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
          {budget.target && budget.targetMode ? (
            <p>
              Target: <span className="font-semibold text-ink">{formatINR(budget.target)}</span>{" "}
              {budget.targetMode === "per_person" ? "per person" : "total"}
            </p>
          ) : (
            <p>Add a budget next time for a fit check.</p>
          )}
          <p className="mt-0.5">Style switch recalculates local estimates.</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[230px_1fr]">
        <div>
          <DonutChart items={chartItems} total={displayTotalGroup} />
          <ul className="mt-3 space-y-1.5">
            {chartItems.map((item) => (
              <li key={item.label} className="flex items-center justify-between gap-2 text-[10px]">
                <span className="flex min-w-0 items-center gap-1.5 text-muted">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: item.color }} />
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums text-ink">
                  {formatINR(item.value)}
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
                {displayLines.map((line) => (
                  <tr key={line.category} className="border-b border-border last:border-0 ">
                    <th scope="row" className="py-2.5 pr-2 font-medium text-ink">{line.category}</th>
                    <td className="py-2.5 text-right tabular-nums text-ink">
                      <span className="inline-flex items-center gap-1">
                        {formatINR(line.perPerson.amount)}
                        <CostBadge kind={line.perPerson.kind} />
                      </span>
                    </td>
                    <td className="py-2.5 text-right tabular-nums text-muted">
                      {formatINR(line.groupTotal.amount)}
                    </td>
                  </tr>
                ))}
                <tr className="border-b border-border ">
                  <th scope="row" className="py-2.5 pr-2 font-medium text-ink">
                    Emergency reserve ({strictBudget ? "5" : "10"}%)
                  </th>
                  <td className="py-2.5 text-right tabular-nums text-ink">
                    <span className="inline-flex items-center gap-1">
                      {formatINR(displayReservePerPerson)}
                      <CostBadge kind="estimate" />
                    </span>
                  </td>
                  <td className="py-2.5 text-right tabular-nums text-muted">{formatINR(displayReserveGroup)}</td>
                </tr>
                <tr className="border-t-2 border-accent/30">
                  <th scope="row" className="py-3 pr-2 font-extrabold text-ink">Total</th>
                  <td className="py-3 text-right font-extrabold tabular-nums text-ink">
                    {formatINR(displayTotalPerPerson)}
                  </td>
                  <td className="py-3 text-right font-extrabold tabular-nums text-ink">
                    {formatINR(displayTotalGroup)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-muted">
            Costs marked &ldquo;verified&rdquo; were supported by Tavily research on this run.
            Everything else is a planning estimate. The style switch changes the estimates only —
            never a real booking.
          </p>
        </div>
      </div>

      {budget.status === "over" ? (
        <div className="mt-4 rounded-2xl border border-rose-200/70 bg-rose-50/60 p-3">
          <p className="flex items-center gap-2 text-xs font-bold text-rose-800">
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
          {whatIfError ? (
            <p role="alert" className="mt-2 flex items-start gap-1.5 text-[10px] text-rose-700">
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
              {whatIfError}
            </p>
          ) : null}
        </div>
      ) : null}
    </PlanSection>
  );
}
