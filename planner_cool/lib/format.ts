import { formatDate, formatDateRange, formatDateTime } from "@/lib/dates";
import { estimateMinutesLabel } from "@/lib/routing/timeline";
import type { Money, TripPlan } from "@/lib/schemas/plan";

export const travelMinutesLabel = estimateMinutesLabel;

export function safeHttpUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function sourceHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function moneyLabel(amount: Money, perPerson = false): string {
  const formatted = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Math.round(amount.amount));
  return perPerson ? `${formatted} pp` : formatted;
}

export function planToText(plan: TripPlan): string {
  const lines: string[] = [];
  lines.push(`WANDERWISE PLAN — ${plan.destination.name}, ${plan.destination.region}`);
  lines.push(
    `Dates: ${formatDateRange(plan.facts.startDate, plan.facts.endDate)} · ${plan.facts.days} days · ${plan.facts.travellers} traveller(s) · ${plan.facts.tripType}`,
  );
  lines.push(`Generated: ${formatDateTime(plan.createdAt)}`);
  lines.push("");
  lines.push("WHY THIS TRIP");
  lines.push(plan.destination.whyChosen);
  lines.push("");
  if (plan.assumptions.length) {
    lines.push("ASSUMPTIONS");
    for (const assumption of plan.assumptions) lines.push(`- ${assumption}`);
    lines.push("");
  }
  for (const day of plan.days) {
    lines.push(`DAY ${day.day}${day.date ? ` · ${formatDate(day.date)}` : ""} — ${day.title}`);
    for (const item of day.items) {
      if (item.type === "travel") {
        lines.push(`   ↳ Drive ≈ ${travelMinutesLabel(item.minutes ?? 0)}`);
        continue;
      }
      lines.push(
        `  ${item.startTime}–${item.endTime} ${item.place} (${item.type}) — ${moneyLabel(item.cost, true)}, ${item.cost.kind}`,
      );
      if (item.tip) lines.push(`    Tip: ${item.tip}`);
      if (item.travelTimeToNext) {
        lines.push(`    Next: ${item.travelTimeToNext}${item.transportMode ? ` by ${item.transportMode}` : ""}`);
      }
    }
    if (typeof day.dayTravelMinutes === "number" && day.dayTravelMinutes > 0) {
      lines.push(`  Driving today: ≈ ${travelMinutesLabel(day.dayTravelMinutes)}`);
    }
    lines.push("");
  }
  lines.push("BUDGET");
  for (const line of plan.budget.lines) {
    lines.push(
      `  ${line.category}: ${moneyLabel(line.perPerson, true)} · ${moneyLabel(line.groupTotal)} total (${line.perPerson.kind})`,
    );
  }
  lines.push(`  Emergency reserve: ${moneyLabel(plan.budget.emergencyReserve, true)} per person`);
  lines.push(`  Total: ${moneyLabel(plan.budget.totalPerPerson, true)} · ${moneyLabel(plan.budget.totalGroup)} group`);
  lines.push(`  Status: ${plan.budget.status === "over" ? `Over budget by ${moneyLabel(plan.budget.overBy ?? plan.budget.totalGroup)}` : plan.budget.status === "within" ? "Within budget" : "No budget target"}`);
  lines.push("");
  lines.push("SAFETY");
  lines.push(`Last updated: ${plan.safety.lastUpdated}`);
  for (const item of plan.safety.weather) lines.push(`- ${item}`);
  for (const item of plan.safety.advisories) lines.push(`- ${item}`);
  lines.push("");
  lines.push("SOURCES");
  for (const source of plan.sources) lines.push(`- ${source.title}: ${source.url}`);
  lines.push("");
  lines.push("Generated with WanderWise. Verify prices, opening hours and safety advice before booking.");
  return lines.join("\n");
}
