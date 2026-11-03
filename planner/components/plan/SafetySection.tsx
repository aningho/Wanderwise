import {
  Activity,
  CloudSun,
  HeartPulse,
  Landmark,
  Phone,
  Scale,
  ShieldAlert,
  TriangleAlert,
} from "lucide-react";

import { formatDate } from "@/lib/dates";
import type { TripPlan } from "@/lib/schemas/plan";
import { InfoList, PlanSection, SourceList } from "@/components/plan/PlanSection";

export function SafetySection({ plan }: { plan: TripPlan }) {
  const safety = plan.safety;

  return (
    <PlanSection
      id="safety"
      title="Safety & risks"
      subtitle={`Last updated ${formatDate(safety.lastUpdated)}. Not a substitute for official advice.`}
      icon={ShieldAlert}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-xs font-bold text-ink">
            <CloudSun className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            Weather
          </h3>
          <div className="mt-1.5"><InfoList items={safety.weather} /></div>
        </div>
        <div>
          <h3 className="flex items-center gap-1.5 text-xs font-bold text-ink">
            <TriangleAlert className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
            Hazards
          </h3>
          <div className="mt-1.5"><InfoList items={safety.hazards} tone="warning" /></div>
        </div>
        <div>
          <h3 className="flex items-center gap-1.5 text-xs font-bold text-ink">
            <ShieldAlert className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            Advisories
          </h3>
          <div className="mt-1.5"><InfoList items={safety.advisories} /></div>
        </div>
        <div>
          <h3 className="flex items-center gap-1.5 text-xs font-bold text-ink">
            <Activity className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            Activity risks
          </h3>
          <div className="mt-1.5"><InfoList items={safety.activityRisks} /></div>
        </div>
        <div>
          <h3 className="flex items-center gap-1.5 text-xs font-bold text-ink">
            <HeartPulse className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
            Health
          </h3>
          <div className="mt-1.5"><InfoList items={safety.health} tone="warning" /></div>
        </div>
        <div>
          <h3 className="flex items-center gap-1.5 text-xs font-bold text-ink">
            <Scale className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            Local laws &amp; culture
          </h3>
          <div className="mt-1.5"><InfoList items={safety.localLaws} /></div>
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-white/55 bg-white/45 p-3 dark:border-white/10 dark:bg-white/[0.05]">
        <h3 className="flex items-center gap-1.5 text-xs font-bold text-ink">
          <Phone className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          Emergency numbers
        </h3>
        <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
          {safety.emergencyNumbers.map((item) => (
            <p key={`${item.label}-${item.number}`} className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-muted">{item.label}</span>
              <a href={`tel:${item.number}`} className="font-bold text-accent underline-offset-2 hover:underline">
                {item.number}
              </a>
            </p>
          ))}
        </div>
      </div>

      <div className="mt-4">
        <h3 className="flex items-center gap-1.5 text-xs font-bold text-ink">
          <Landmark className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          Safety sources
        </h3>
        <div className="mt-2">
          <SourceList sources={safety.sources} />
        </div>
      </div>
    </PlanSection>
  );
}
