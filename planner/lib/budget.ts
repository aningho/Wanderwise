import type { Budget, Money } from "@/lib/schemas/plan";
import { BUDGET_STYLES } from "@/lib/constants";

export type BudgetStyle = (typeof BUDGET_STYLES)[number];

export const BUDGET_STYLE_FACTORS: Record<BudgetStyle, Record<string, number>> = {
  "Budget-friendly": {
    transport: 0.8,
    accommodation: 0.65,
    food: 0.75,
    activities: 0.7,
    shopping: 0.7,
    other: 1,
  },
  Balanced: {
    transport: 1,
    accommodation: 1,
    food: 1,
    activities: 1,
    shopping: 1,
    other: 1,
  },
  Premium: {
    transport: 1.35,
    accommodation: 1.7,
    food: 1.35,
    activities: 1.3,
    shopping: 1.2,
    other: 1.1,
  },
  Luxury: {
    transport: 1.8,
    accommodation: 3,
    food: 2,
    activities: 2,
    shopping: 1.5,
    other: 1.2,
  },
};

function categoryKey(category: string): keyof (typeof BUDGET_STYLE_FACTORS)["Balanced"] {
  const key = category.toLowerCase();
  if (key.includes("transport") || key.includes("travel")) return "transport";
  if (key.includes("accommodation") || key.includes("stay")) return "accommodation";
  if (key.includes("food") || key.includes("meal")) return "food";
  if (key.includes("activit")) return "activities";
  if (key.includes("shopping")) return "shopping";
  return "other";
}

function categoryFactor(category: string, style: BudgetStyle): number {
  return BUDGET_STYLE_FACTORS[style][categoryKey(category)];
}

function normalizeBudgetStyle(style: string): BudgetStyle {
  return (BUDGET_STYLES as readonly string[]).includes(style)
    ? (style as BudgetStyle)
    : "Balanced";
}

export function roundMoney(amount: number): number {
  return Math.max(0, Math.round(amount));
}

export function money(amount: number, kind: "verified" | "estimate" = "estimate"): Money {
  return { amount: roundMoney(amount), currency: "INR", kind };
}

export function budgetStatus(
  totalPerPerson: number,
  totalGroup: number,
  target?: number | null,
  targetMode?: "per_person" | "total" | null,
): Pick<Budget, "status" | "overBy"> {
  if (!target || !targetMode) {
    return { status: "none", overBy: null };
  }
  const comparable = targetMode === "per_person" ? totalPerPerson : totalGroup;
  const difference = comparable - target;
  if (difference > 0) {
    return {
      status: "over",
      overBy: money(difference),
    };
  }
  return { status: "within", overBy: null };
}

/** Recalculate totals from budget lines plus a 10% emergency reserve. */
export function recalculateBudget(budget: Budget): Budget {
  const lines = budget.lines.map((line) => ({
    ...line,
    perPerson: { ...line.perPerson, amount: roundMoney(line.perPerson.amount) },
    groupTotal: { ...line.groupTotal, amount: roundMoney(line.groupTotal.amount) },
  }));
  const perPersonSubtotal = lines.reduce((sum, line) => sum + line.perPerson.amount, 0);
  const groupSubtotal = lines.reduce((sum, line) => sum + line.groupTotal.amount, 0);
  const reservePerPerson = perPersonSubtotal * 0.1;
  const reserveGroup = groupSubtotal * 0.1;
  const totalPerPerson = money(perPersonSubtotal + reservePerPerson);
  const totalGroup = money(groupSubtotal + reserveGroup);
  const status = budgetStatus(
    totalPerPerson.amount,
    totalGroup.amount,
    budget.target,
    budget.targetMode,
  );

  return {
    ...budget,
    lines,
    totalPerPerson,
    totalGroup,
    emergencyReserve: {
      amount: roundMoney(reservePerPerson),
      currency: "INR",
      kind: "estimate",
    },
    ...status,
  };
}

/**
 * Recalculate the budget for a different travel style.
 * This is a local estimate, not a live quote.
 */
export function applyBudgetStyle(budget: Budget, style: BudgetStyle): Budget {
  const currentStyle = normalizeBudgetStyle(budget.style);
  const lines = budget.lines.map((line) => {
    const currentFactor = categoryFactor(line.category, currentStyle);
    const nextFactor = categoryFactor(line.category, style);
    const factor = currentFactor > 0 ? nextFactor / currentFactor : 1;
    return {
      ...line,
      perPerson: money(line.perPerson.amount * factor),
      groupTotal: money(line.groupTotal.amount * factor),
    };
  });

  return recalculateBudget({
    ...budget,
    style,
    lines,
  });
}

export function budgetStatusLabel(budget: Budget): string {
  if (budget.status === "none") return "Budget estimate";
  if (budget.status === "within") return "Within budget";
  return `Over budget by ${formatINR(budget.overBy?.amount ?? 0)}`;
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Math.round(amount || 0));
}
