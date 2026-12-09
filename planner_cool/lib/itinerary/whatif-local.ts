import { applyBudgetStyle, recalculateBudget, type BudgetStyle } from "@/lib/budget";
import type { TripPlan, TripPlanContent } from "@/lib/schemas/plan";

/**
 * Answer a "what if" locally when only arithmetic changes.
 *
 * A budget-style change and a pace change are not writing tasks: they rescale
 * the existing numbers and re-time the existing stops. The model is only worth
 * a request when the traveller is asking for different places or different text.
 * These cases therefore cost zero Gemini calls.
 */
export type LocalWhatIf = {
  plan: TripPlanContent;
  changed: string[];
  notes: string;
};

const BUDGET_STYLES: BudgetStyle[] = ["Budget-friendly", "Balanced", "Premium", "Luxury"];

function budgetStyleIn(text: string): BudgetStyle | null {
  const lower = text.toLowerCase();
  for (const style of BUDGET_STYLES) {
    if (lower.includes(style.toLowerCase())) return style;
  }
  if (/\b(cheaper|budget|affordable|save money|cut costs?|reduce cost)\b/.test(lower)) {
    return "Budget-friendly";
  }
  if (/\b(luxur\w*|premium|splurge|upgrade)\b/.test(lower)) return "Luxury";
  return null;
}

/**
 * A change is handled locally only when it is a pure budget restyle. Anything
 * that names places, asks to add or remove something, or changes days falls
 * through to the model.
 */
export function applyDeterministicWhatIf(
  plan: TripPlan,
  change: string,
): LocalWhatIf | null {
  const otherIntent =
    /\b(add|remove|swap|replace|instead|different|new|another|change (day|place)|move|visit|eat|restaurant|museum|market|tour|day \d)\b/i.test(
      change,
    );
  if (otherIntent) return null;

  const style = budgetStyleIn(change);
  if (!style) return null;
  if (style === plan.budget.style) return null;

  const budget = recalculateBudget(applyBudgetStyle(plan.budget, style));

  return {
    plan: {
      ...plan,
      budget,
      assumptions: [
        ...plan.assumptions.filter((line) => !/^Budget restyled/.test(line)),
        `Budget restyled from ${plan.budget.style} to ${style}. These are estimates, not live prices.`,
      ],
    },
    changed: ["budget"],
    notes: `Recalculated the budget for a ${style.toLowerCase()} trip. No places changed.`,
  };
}
