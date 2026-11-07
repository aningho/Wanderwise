import { budgetStatus, money, roundMoney } from "@/lib/budget";
import type { Hotel } from "@/lib/schemas/enrichment";
import type { Budget, BudgetLine, TripPlan } from "@/lib/schemas/plan";

export type BudgetSelections = {
  hotel?: Hotel | null;
  transport?: { fare: number; priceStatus: "found" | "estimate" | "na"; pricePerPerson?: boolean } | null;
  foodEstimate?: number | null;
};

export type BudgetSummary = {
  lines: BudgetLine[];
  groupSubtotal: number;
  perPersonSubtotal: number;
  reserveRate: number;
  reserveGroup: number;
  reservePerPerson: number;
  totalGroup: number;
  totalPerPerson: number;
  cap: number | null;
  targetMode: "per_person" | "total" | null;
  remaining: number | null;
  within: boolean;
  overBy: number;
  status: "within" | "over" | "none";
  strict: boolean;
};

function replaceLine(
  lines: BudgetLine[],
  words: string[],
  groupTotal: number,
  kind: "verified" | "estimate",
  travellers: number,
): BudgetLine[] {
  return lines.map((line) =>
    words.some((word) => line.category.toLowerCase().includes(word))
      ? {
          ...line,
          groupTotal: { ...line.groupTotal, amount: roundMoney(groupTotal), kind },
          perPerson: {
            ...line.perPerson,
            amount: roundMoney(groupTotal / Math.max(1, travellers)),
            kind,
          },
        }
      : line,
  );
}

function withSelections(plan: TripPlan, selections?: BudgetSelections): BudgetLine[] {
  let lines = plan.budget.lines.map((line) => ({
    ...line,
    perPerson: { ...line.perPerson, amount: roundMoney(line.perPerson.amount) },
    groupTotal: { ...line.groupTotal, amount: roundMoney(line.groupTotal.amount) },
  }));
  const travellers = Math.max(1, plan.facts.travellers);
  const hotel = selections?.hotel;
  if (hotel && hotel.pricePerNight !== null && hotel.priceStatus !== "na") {
    const nights = Math.max(1, plan.facts.days - 1);
    const total = hotel.totalForStay ?? hotel.pricePerNight * nights;
    lines = lines.map((line) => {
      if (!/accommodation|stay|hotel/i.test(line.category)) return line;
      const kind = hotel.priceStatus === "found" ? "verified" : "estimate";
      return {
        ...line,
        groupTotal: { ...line.groupTotal, amount: roundMoney(total), kind },
        perPerson: { ...line.perPerson, amount: roundMoney(total / travellers), kind },
      };
    });
  }
  const transport = selections?.transport;
  if (transport && transport.priceStatus !== "na") {
    const perPerson = transport.pricePerPerson === false ? transport.fare / travellers : transport.fare;
    const group = perPerson * travellers;
    lines = replaceLine(
      lines,
      ["transport", "travel", "train", "flight", "bus"],
      group,
      transport.priceStatus === "found" ? "verified" : "estimate",
      travellers,
    ).map((line) => {
      if (!/transport|travel|train|flight|bus/i.test(line.category)) return line;
      return {
        ...line,
        perPerson: { ...line.perPerson, amount: roundMoney(perPerson) },
      };
    });
  }
  if (selections?.foodEstimate) {
    lines = replaceLine(
      lines,
      ["food", "meal"],
      selections.foodEstimate,
      "estimate",
      travellers,
    );
  }
  return lines;
}

export function calculateBudget(
  plan: TripPlan,
  options: { strict?: boolean; reserveRate?: number; selections?: BudgetSelections } = {},
): BudgetSummary {
  const strict = Boolean(options.strict);
  const reserveRate = options.reserveRate ?? (strict ? 0.05 : 0.1);
  const sourceLines = withSelections(plan, options.selections);
  const lines = sourceLines.map((line) => {
    const isShopping = /shopping/i.test(line.category);
    const conservative = strict && line.groupTotal.kind === "estimate" ? 1.1 : 1;
    const amount = strict && isShopping ? 0 : line.groupTotal.amount * conservative;
    const perPerson =
      strict && isShopping ? 0 : line.perPerson.amount * conservative;
    return {
      ...line,
      groupTotal: { ...line.groupTotal, amount: roundMoney(amount) },
      perPerson: { ...line.perPerson, amount: roundMoney(perPerson) },
    };
  });

  const groupSubtotal = lines.reduce((sum, line) => sum + line.groupTotal.amount, 0);
  const perPersonSubtotal = lines.reduce((sum, line) => sum + line.perPerson.amount, 0);
  const reserveGroup = roundMoney(groupSubtotal * reserveRate);
  const reservePerPerson = roundMoney(perPersonSubtotal * reserveRate);
  const totalGroup = groupSubtotal + reserveGroup;
  const totalPerPerson = perPersonSubtotal + reservePerPerson;
  const cap = plan.budget.target ?? null;
  const targetMode = plan.budget.targetMode ?? null;
  const status = budgetStatus(totalPerPerson, totalGroup, cap, targetMode);
  const used = targetMode === "per_person" ? totalPerPerson : totalGroup;
  const remaining = cap === null ? null : cap - used;

  return {
    lines,
    groupSubtotal,
    perPersonSubtotal,
    reserveRate,
    reserveGroup,
    reservePerPerson,
    totalGroup,
    totalPerPerson,
    cap,
    targetMode,
    remaining,
    within: status.status !== "over",
    overBy: status.overBy?.amount ?? 0,
    status: status.status,
    strict,
  };
}

export type BudgetCandidate = { label: string; plan: TripPlan };

export function autoFixBudget(
  plan: TripPlan,
  candidates: BudgetCandidate[],
  options: { strict?: boolean; maxRounds?: number } = {},
): { plan: TripPlan; fitted: boolean; rounds: number; summary: BudgetSummary } {
  const strict = options.strict !== false;
  const maxRounds = options.maxRounds ?? 3;
  let current = plan;
  let summary = calculateBudget(current, { strict });
  let rounds = 0;

  for (const candidate of candidates) {
    if (rounds >= maxRounds) break;
    if (!summary.cap || summary.status !== "over") break;
    const nextSummary = calculateBudget(candidate.plan, { strict });
    if (nextSummary.totalGroup >= summary.totalGroup) continue;
    current = candidate.plan;
    summary = nextSummary;
    rounds += 1;
  }

  return { plan: current, fitted: summary.status !== "over", rounds, summary };
}

export function applyBudgetToPlan(plan: TripPlan, summary: BudgetSummary): TripPlan {
  const budget: Budget = {
    ...plan.budget,
    lines: summary.lines,
    emergencyReserve: {
      ...money(summary.reserveGroup),
      amount: summary.reserveGroup,
    },
    totalPerPerson: money(summary.totalPerPerson),
    totalGroup: money(summary.totalGroup),
    status: summary.status,
    overBy: summary.overBy ? money(summary.overBy) : null,
  };
  return { ...plan, budget };
}
