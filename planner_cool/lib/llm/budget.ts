/**
 * A hard cap on LLM calls for one unit of work (one plan generation, one lazy
 * enrichment load, one regenerate-a-day action).
 *
 * The gateway refuses a call once the budget is spent and the caller falls back
 * to deterministic text. A budget is intentionally a mutable object: the route
 * creates it, passes it down, and the telemetry log can report `used`.
 */
export type CallBudget = {
  readonly label: string;
  readonly max: number;
  used: number;
};

export function createBudget(label: string, max: number): CallBudget {
  return { label, max: Math.max(0, Math.round(max)), used: 0 };
}

export function budgetRemaining(budget: CallBudget): number {
  return Math.max(0, budget.max - budget.used);
}

export function budgetExhausted(budget: CallBudget): boolean {
  return budget.used >= budget.max;
}

/** Consume one call. Returns false when the budget is already spent. */
export function spendBudget(budget: CallBudget): boolean {
  if (budgetExhausted(budget)) return false;
  budget.used += 1;
  return true;
}

/** Process-wide default budgets for callers that do not pass one (enrichment). */
const globalStore = globalThis as typeof globalThis & {
  __wanderwiseLlmBudgets?: Map<string, CallBudget>;
};

function budgetRegistry(): Map<string, CallBudget> {
  if (!globalStore.__wanderwiseLlmBudgets) {
    globalStore.__wanderwiseLlmBudgets = new Map();
  }
  return globalStore.__wanderwiseLlmBudgets;
}

/**
 * A per-request budget stored on the global registry so route handlers that are
 * split across modules can still share it without threading it through every
 * schema. Keyed by a caller-supplied request id.
 */
export function budgetFor(requestId: string, label: string, max: number): CallBudget {
  const registry = budgetRegistry();
  const existing = registry.get(requestId);
  if (existing) return existing;
  const created = createBudget(label, max);
  registry.set(requestId, created);
  return created;
}

export function clearBudgets(): void {
  budgetRegistry().clear();
}
