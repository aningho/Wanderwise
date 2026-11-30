import { recalculateBudget } from "@/lib/budget";
import type { TripPlan, TripPlanContent } from "@/lib/schemas/plan";

export function stripPlanMeta(plan: TripPlan): TripPlanContent {
  const copy: Partial<TripPlan> = structuredClone(plan);
  delete copy.id;
  delete copy.createdAt;
  return copy as TripPlanContent;
}

/**
 * Keep AI output internally consistent before it reaches the UI:
 * ordered days, matching day count, and budget totals that add up.
 */
export function normalizePlanContent(content: TripPlanContent): TripPlanContent {
  const days = [...content.days]
    .sort((a, b) => a.day - b.day)
    .map((day, index) => ({
      ...day,
      day: index + 1,
    }));

  return {
    ...content,
    days,
    facts: {
      ...content.facts,
      days: days.length,
    },
    budget: recalculateBudget(content.budget),
    sources: content.sources.filter(
      (source, index, list) => list.findIndex((item) => item.url === source.url) === index,
    ),
  };
}
