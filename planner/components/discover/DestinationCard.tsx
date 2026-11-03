"use client";

import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  CloudSun,
  FileText,
  Loader2,
  MapPin,
  ShieldCheck,
  Wallet,
} from "lucide-react";

import { formatINR } from "@/lib/budget";
import { formatDate } from "@/lib/dates";
import type { Recommendation } from "@/lib/schemas/plan";
import { cn } from "@/lib/utils";

function ScoreRing({ score }: { score: number }) {
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const dash = (Math.min(100, Math.max(0, score)) / 100) * circumference;

  return (
    <div className="relative h-16 w-16 shrink-0" aria-label={`Match score ${score} out of 100`}>
      <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90">
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          stroke="rgba(124, 104, 255, 0.16)"
          strokeWidth="6"
        />
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          stroke="rgb(var(--accent))"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference}`}
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-sm font-extrabold text-ink">
        {Math.round(score)}
      </span>
    </div>
  );
}

function BreakdownBar({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="flex items-center justify-between text-[10px] font-medium text-muted">
        <span>{label}</span>
        <span className="tabular-nums">{Math.round(value)}/25</span>
      </div>
      <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-white/60 dark:bg-white/10">
        <div
          className="h-full rounded-full bg-accent/80"
          style={{ width: `${Math.min(100, (value / 25) * 100)}%` }}
        />
      </div>
    </div>
  );
}

export function DestinationCard({
  recommendation,
  onChoose,
  choosing = false,
  disabled = false,
}: {
  recommendation: Recommendation;
  onChoose?: (recommendation: Recommendation) => void;
  choosing?: boolean;
  disabled?: boolean;
}) {
  const {
    name,
    region,
    country,
    pitch,
    whySuitsYou,
    estimatedCost,
    travel,
    weather,
    activities,
    safetyNotes,
    documents,
    matchScore,
    scoreBreakdown,
  } = recommendation;

  return (
    <article className="glass flex flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-accent">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            {region}{country && country !== region ? `, ${country}` : ""}
          </div>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-ink">{name}</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">{pitch}</p>
        </div>
        <ScoreRing score={matchScore} />
      </div>

      <div className="mt-4">
        <h3 className="text-xs font-bold uppercase tracking-wide text-ink">Why this suits you</h3>
        <ul className="mt-2 space-y-1.5">
          {whySuitsYou.map((reason) => (
            <li key={reason} className="flex items-start gap-2 text-xs leading-relaxed text-muted">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              {reason}
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-4 grid gap-2">
        <div className="rounded-xl bg-white/45 p-3 dark:bg-white/[0.05]">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-muted">
            <Wallet className="h-3 w-3" aria-hidden="true" />
            Estimated cost
          </p>
          <p className="mt-0.5 text-sm font-bold text-ink">
            {formatINR(estimatedCost.lowTotal.amount)} – {formatINR(estimatedCost.highTotal.amount)} total
          </p>
          <p className="text-[11px] text-muted">
            {formatINR(estimatedCost.lowPerPerson.amount)} – {formatINR(estimatedCost.highPerPerson.amount)} per person · estimate
          </p>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-xl bg-white/45 p-3 dark:bg-white/[0.05]">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-muted">
              <Clock3 className="h-3 w-3" aria-hidden="true" />
              Travel
            </p>
            <p className="mt-0.5 text-xs font-semibold text-ink">{travel.time}</p>
            <p className="text-[11px] text-muted">Best: {travel.bestMode}</p>
          </div>
          <div className="rounded-xl bg-white/45 p-3 dark:bg-white/[0.05]">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-muted">
              <CloudSun className="h-3 w-3" aria-hidden="true" />
              Weather · {weather.seasonFit}
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{weather.summary}</p>
            <p className="mt-1 text-[10px] text-muted/80">Checked {formatDate(weather.sourceDate)}</p>
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1">
        {activities.map((activity) => (
          <span key={activity} className="rounded-full bg-accent-soft/70 px-2 py-0.5 text-[10px] font-medium text-accent dark:bg-accent/15">
            {activity}
          </span>
        ))}
      </div>

      {travel.notes ? (
        <p className="mt-2 text-[11px] leading-relaxed text-muted">{travel.notes}</p>
      ) : null}

      <div className="mt-3 grid gap-1.5">
        {safetyNotes.slice(0, 2).map((note) => (
          <p key={note} className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
            <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-accent" aria-hidden="true" />
            {note}
          </p>
        ))}
        {documents.slice(0, 2).map((document) => (
          <p key={document} className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
            <FileText className="mt-0.5 h-3 w-3 shrink-0 text-accent" aria-hidden="true" />
            {document}
          </p>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-xl border border-white/60 p-3 dark:border-white/10">
        <BreakdownBar label="Budget fit" value={scoreBreakdown.budget} />
        <BreakdownBar label="Time fit" value={scoreBreakdown.time} />
        <BreakdownBar label="Interest fit" value={scoreBreakdown.interests} />
        <BreakdownBar label="Season fit" value={scoreBreakdown.season} />
      </div>

      {onChoose ? (
        <div className="mt-4 flex-1" />
      ) : null}

      {onChoose ? (
        <button
          type="button"
          onClick={() => onChoose(recommendation)}
          disabled={disabled || choosing}
          className={cn("btn-primary mt-4 w-full text-xs", choosing && "cursor-wait")}
        >
          {choosing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Building itinerary…
            </>
          ) : (
            <>
              Plan this trip
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </>
          )}
        </button>
      ) : null}
    </article>
  );
}
