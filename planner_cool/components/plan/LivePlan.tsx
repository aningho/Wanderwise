"use client";

import {
  AlertTriangle,
  BedDouble,
  Bus,
  CircleDollarSign,
  Loader2,
  MapPin,
  Utensils,
} from "lucide-react";

import { formatINR } from "@/lib/budget";
import type { LivePlanState } from "@/lib/client/use-plan-stream";
import { stageMessage } from "@/lib/client/use-plan-stream";
import { formatDateRange } from "@/lib/dates";
import type { TripRequest } from "@/lib/schemas/tripRequest";
import { Skeleton } from "@/components/wander";

function statusBadge(status: string, source: string) {
  if (status === "failed") return "border-warning/40 bg-warning-soft text-warning";
  if (status === "degraded" || source === "fallback") {
    return "border-ink/30 bg-sun text-ink";
  }
  return "border-success/40 bg-success-soft text-success";
}

function sectionLabel(status: string, source: string): string {
  if (status === "failed") return "Unavailable";
  if (status === "degraded" || source === "fallback") return "Using estimates";
  if (source === "cache") return "From saved research";
  return "Live data";
}

function SectionHeader({
  icon: Icon,
  title,
  status,
  source,
}: {
  icon: typeof BedDouble;
  title: string;
  status?: string;
  source?: string;
}) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink">
        <Icon className="h-3.5 w-3.5 text-ember" aria-hidden="true" />
        {title}
      </h3>
      {status && source ? (
        <span
          className={`rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ${statusBadge(status, source)}`}
        >
          {sectionLabel(status, source)}
        </span>
      ) : null}
    </div>
  );
}

function LoadingRows({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="rounded-xl border border-ink/10 bg-paper/60 p-3">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="mt-2 h-4 w-48" />
          <Skeleton className="mt-1 h-3 w-24" />
        </div>
      ))}
    </div>
  );
}

export function LivePlan({
  request,
  state,
  onRetry,
  onCancel,
}: {
  request: TripRequest;
  state: LivePlanState;
  onRetry?: () => void;
  onCancel?: () => void;
}) {
  const destination = request.to ?? "Your destination";
  const budget = state.budget;
  const itinerary = state.itinerary;

  return (
    <section id="live-plan" className="glass mt-5 scroll-mt-24 p-4 sm:p-5" aria-live="polite">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-ember">
            Building your plan
          </p>
          <h2 className="display mt-1 text-3xl leading-none text-ink">{destination}</h2>
          <p className="mt-1 text-[11px] text-muted">
            {formatDateRange(request.startDate, request.endDate)} ·{" "}
            {request.people ?? 1} traveller{(request.people ?? 1) === 1 ? "" : "s"}
          </p>
        </div>
        <div className="rounded-2xl border-2 border-ink bg-sun/50 px-3 py-2 text-right">
          <p className="text-[9px] font-bold uppercase tracking-wide text-muted">Your budget</p>
          <p className="text-sm font-extrabold text-ink">
            {request.budget ? formatINR(request.budget) : "Not set"}
          </p>
        </div>
      </div>

      {state.status === "error" ? (
        <div className="mt-3 rounded-2xl border-2 border-warning/40 bg-warning-soft p-3 text-xs text-warning">
          <p className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {state.error}
          </p>
          {onRetry ? (
            <button type="button" onClick={onRetry} className="btn-secondary mt-2 text-[11px]">
              Try again
            </button>
          ) : null}
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-[11px] font-semibold text-muted">
            {state.status === "streaming" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-ember" aria-hidden="true" />
            ) : null}
            {state.status === "done" ? "Plan ready — saving your trip…" : stageMessage(state.stages)}
          </p>
          {state.status === "streaming" && onCancel ? (
            <button type="button" onClick={onCancel} className="btn-secondary px-2.5 py-1 text-[10px]">
              Stop
            </button>
          ) : null}
        </div>
      )}

      {state.places ? (
        <p className="mt-1 text-[10px] text-muted">
          {state.places.total} places found · {state.places.google} from Google Places
          {state.places.ai ? ` · ${state.places.ai} suggested` : ""}
          {state.places.cached ? " · reused a saved pool" : ""}
        </p>
      ) : null}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <div className="rounded-2xl border-2 border-ink/15 bg-white/40 p-3">
            <SectionHeader icon={MapPin} title="Map" />
            <div className="grid h-28 place-items-center rounded-xl bg-paper/70 text-[10px] text-muted">
              {itinerary ? "Map pins are ready on the saved plan." : "Waiting for your days…"}
            </div>
          </div>

          <div className="rounded-2xl border-2 border-ink/15 bg-white/40 p-3">
            <SectionHeader icon={MapPin} title="Itinerary" />
          {itinerary ? (
            <div className="space-y-2">
              {itinerary.map((day) => (
                <div key={day.day} className="rounded-xl border border-ink/10 bg-paper/70 p-2.5">
                  <p className="text-[11px] font-bold text-ink">
                    Day {day.day} · {day.title}
                  </p>
                  <ul className="mt-1 space-y-0.5">
                    {day.items.slice(0, 6).map((item) => (
                      <li key={item.id} className="flex items-center gap-1.5 text-[10px] text-muted">
                        <span className="w-10 shrink-0 font-mono text-[9px] text-ink/60">
                          {item.startTime}
                        </span>
                        <span className="truncate text-ink/80">{item.place}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <LoadingRows rows={2} />
          )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl border-2 border-ink/15 bg-white/40 p-3">
            <SectionHeader
              icon={BedDouble}
              title="Where to stay"
              status={state.stay?.status}
              source={state.stay?.source}
            />
            {!state.stay ? (
              <LoadingRows rows={2} />
            ) : state.stay.data.options.length ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {state.stay.data.options.slice(0, 3).map((hotel) => (
                  <div key={`${hotel.tier}-${hotel.name}`} className="rounded-xl bg-paper/70 p-2.5">
                    <p className="text-[9px] font-bold uppercase tracking-wide text-muted">
                      {hotel.tier}
                    </p>
                    <p className="text-[11px] font-bold text-ink">{hotel.name}</p>
                    <p className="mt-0.5 text-[10px] font-semibold text-ink">
                      {hotel.pricePerNight !== null
                        ? `${hotel.priceStatus === "estimate" ? "~ " : ""}${formatINR(hotel.pricePerNight)} / night`
                        : "— no live price"}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[10px] text-muted">
                {state.stay.data.note ?? "No live hotel price was found; budget uses an estimate."}
              </p>
            )}
          </div>

          <div className="rounded-2xl border-2 border-ink/15 bg-white/40 p-3">
            <SectionHeader
              icon={Bus}
              title="Transport"
              status={state.transport?.status}
              source={state.transport?.source}
            />
            {!state.transport ? (
              <LoadingRows rows={2} />
            ) : state.transport.data.options.length ? (
              <div className="space-y-1.5">
                {state.transport.data.options.slice(0, 4).map((option, index) => (
                  <div
                    key={`${option.direction}-${index}-${option.name}`}
                    className="flex items-center justify-between gap-2 rounded-xl bg-paper/70 px-2.5 py-1.5 text-[10px]"
                  >
                    <span className="truncate text-ink">
                      <span className="mr-1 font-semibold">{option.mode}</span>
                      {option.name}
                    </span>
                    <span className="shrink-0 font-semibold text-ink">
                      {option.fare !== null ? formatINR(option.fare) : "—"}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[10px] text-muted">
                {state.transport.data.note ?? "No live fare was found; budget uses an estimate."}
              </p>
            )}
          </div>

          <div className="rounded-2xl border-2 border-ink/15 bg-white/40 p-3">
            <SectionHeader
              icon={Utensils}
              title="Food plan"
              status={state.food?.status}
              source={state.food?.source}
            />
            {!state.food ? (
              <LoadingRows rows={1} />
            ) : state.food.data.days.length || state.food.data.mustTry.length ? (
              <div>
                {state.food.data.mustTry.length ? (
                  <p className="mb-1.5 flex flex-wrap gap-1">
                    {state.food.data.mustTry.slice(0, 5).map((dish) => (
                      <span
                        key={dish}
                        className="rounded-full bg-sun/70 px-2 py-0.5 text-[9px] font-semibold text-ink"
                      >
                        {dish}
                      </span>
                    ))}
                  </p>
                ) : null}
                {state.food.data.days.slice(0, 3).map((day) => (
                  <p key={day.day} className="text-[10px] leading-relaxed text-muted">
                    <span className="font-semibold text-ink">Day {day.day}:</span>{" "}
                    {[day.breakfast, day.lunch, day.dinner, day.snacks]
                      .filter((place): place is NonNullable<typeof place> => Boolean(place))
                      .map((place) => place.name)
                      .join(" · ") || "No confirmed places"}
                  </p>
                ))}
              </div>
            ) : (
              <p className="text-[10px] text-muted">
                {state.food.data.note ?? "No live food place was found; meal costs are estimates."}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-2xl border-2 border-ink/15 bg-white/40 p-3">
        <SectionHeader icon={CircleDollarSign} title="Budget" />
        {budget ? (
          <div className="space-y-1">
            {budget.breakdown.map((line) => (
              <div
                key={line.category}
                className="flex items-center justify-between gap-2 border-b border-ink/10 py-1 text-[10px] last:border-0"
              >
                <span className="font-medium capitalize text-ink">{line.category}</span>
                <span className="flex items-center gap-1.5">
                  <span
                    key={`${line.category}-${line.amount}-${line.type}`}
                    className="font-semibold text-ink motion-safe:animate-rise"
                  >
                    {line.type === "na"
                      ? line.note === "Calculating…"
                        ? "Calculating…"
                        : "—"
                      : formatINR(line.amount)}
                  </span>
                  <span
                    className={`rounded-full border px-1.5 py-0.5 text-[8px] font-bold uppercase ${
                      line.type === "found"
                        ? "border-success/40 bg-success-soft text-success"
                        : line.type === "estimate"
                          ? "border-ink/30 bg-sun text-ink"
                          : "border-ink/20 bg-paper text-muted"
                    }`}
                  >
                    {line.type === "found" ? "live" : line.type === "estimate" ? "estimate" : "—"}
                  </span>
                </span>
              </div>
            ))}
            <div className="mt-1 flex items-center justify-between border-t-2 border-ink/20 pt-1.5 text-[11px]">
              <span className="font-bold text-ink">
                {budget.calculating ? "Estimated so far" : "Estimated total"}
              </span>
              <span className="font-extrabold text-ink">
                {budget.estimatedTotal > 0 ? formatINR(budget.estimatedTotal) : "Calculating…"}
              </span>
            </div>
            {budget.totalBudget !== null ? (
              <p className="text-right text-[10px] text-muted">
                {budget.overBy !== null
                  ? `Over by ${formatINR(budget.overBy)}`
                  : budget.remaining !== null
                    ? `${formatINR(budget.remaining)} remaining`
                    : ""}
              </p>
            ) : null}
            {budget.overBy !== null ? (
              <p className="mt-1 rounded-xl bg-sun/60 px-2 py-1.5 text-[10px] leading-relaxed text-ink">
                To fit the budget, try a cheaper stay tier, fewer paid attractions, or a different
                transport mode.
              </p>
            ) : null}
          </div>
        ) : (
          <LoadingRows rows={2} />
        )}
      </div>
    </section>
  );
}
