"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BedDouble,
  Bus,
  Check,
  ExternalLink,
  Info,
  Loader2,
  MapPin,
  Plane,
  RefreshCw,
  Star,
  TrainFront,
  Utensils,
} from "lucide-react";

import { formatINR, recalculateBudget } from "@/lib/budget";
import { foodPriceStats } from "@/lib/budget/select";
import { formatLocalAmount } from "@/lib/currency/rates";
import { priceLevelChip } from "@/lib/food/categories";
import { formatDate } from "@/lib/dates";
import { safeHttpUrl, sourceHost } from "@/lib/format";
import type { TripPlan } from "@/lib/schemas/plan";
import type { TripRequest } from "@/lib/schemas/tripRequest";
import type {
  EnrichmentRequest,
  FoodPlace,
  FoodResult,
  HotelOption,
  HotelsResult,
  PriceStatus,
  TransportOption,
  TransportResult,
} from "@/lib/schemas/enrichment";
import {
  enrichmentRequestFor,
  type CombinedEnrichmentResponse,
  type SectionStatus,
} from "@/lib/client/enrichment";
import { sharedEnrichment } from "@/lib/client/enrichment-shared";
import { hotelListingUrl } from "@/lib/client/hotel-links";
import {
  HOTEL_NIGHT_RANGE,
  TRANSPORT_COST_RANGE,
  tierFor,
} from "@/lib/enrichment/fallback";
import { errorMessage } from "@/lib/utils";
import { MAKE_MY_TRIP_URLS } from "@/lib/ai/sources";
import { PlanSection } from "@/components/plan/PlanSection";
import { Skeleton } from "@/components/wander";

/** What gets stored on the trip once enrichment loads successfully. */
export type SavedEnrichment = {
  hotels: unknown[];
  transport: unknown[];
  food: { mustTry: string[]; days: unknown[] };
  checkedAt: string;
  fallback: boolean;
  sections?: Record<string, { status: SectionStatus; source: "live" | "cache" | "fallback" }>;
};

type SavedSelection = {
  hotelIndex?: number | null;
  outboundIndex?: number | null;
  returnIndex?: number | null;
  budgetAdjusted?: boolean;
  hotelReason?: string | null;
  transportReason?: string | null;
};

type SavedSectionState = {
  status?: SectionStatus;
  source?: "live" | "cache" | "fallback";
};

type EnrichState<T> = {
  status: SectionStatus | "idle";
  source: "live" | "cache" | "fallback" | null;
  loading: boolean;
  error: string;
  data: T | null;
  /** True when the section came from the deterministic estimate table. */
  estimated: boolean;
  retry: () => void;
  /** Load on demand. Nothing is fetched until the traveller asks for it. */
  load: () => void;
  /** True once a load has been started, so the UI can show a prompt instead. */
  started: boolean;
  /** Disabled briefly after a retry, to stop spam. */
  canRetry: boolean;
};

function savedSelection(plan: TripPlan): SavedSelection | null {
  const selection = plan.enrichment?.selection;
  return selection ? (selection as SavedSelection) : null;
}

function savedSectionState(
  plan: TripPlan,
  kind: "stay" | "transport" | "food",
): SavedSectionState | null {
  const sections = plan.enrichment?.sections as
    | Record<string, SavedSectionState>
    | undefined;
  return sections?.[kind] ?? null;
}

function sourceLabel(source: "live" | "cache" | "fallback" | null): string {
  if (source === "cache") return "cached research";
  if (source === "fallback") return "estimates";
  return "live data";
}

/**
 * Client-side sharing of the combined enrichment request.
 *
 * Hotels, transport and food used to fire three Gemini calls as soon as a plan
 * page rendered. They now load only on an explicit action, and all three
 * sections share ONE request through lib/client/enrichment-shared.ts, which is
 * also the double-fire guard for strict mode and fast tab switching.
 */
function sectionOf<T>(
  kind: "hotels" | "transport" | "food",
  all: CombinedEnrichmentResponse,
): T {
  if (kind === "hotels") {
    return {
      options: all.hotels.options,
      sources: all.sources,
      checkedAt: all.hotels.checkedAt ?? all.checkedAt,
      note: all.hotels.note,
    } as T;
  }
  if (kind === "transport") {
    return {
      options: all.transport.options,
      sources: all.sources,
      checkedAt: all.transport.checkedAt ?? all.checkedAt,
      note: all.transport.note,
    } as T;
  }
  return {
    mustTry: all.food.mustTry,
    days: all.food.days,
    sources: all.sources,
    checkedAt: all.food.checkedAt ?? all.checkedAt,
    note: all.food.note,
  } as T;
}

function useEnrichment<T>(
  kind: "hotels" | "transport" | "food",
  input: EnrichmentRequest,
  saved?: {
    hotels?: unknown[];
    transport?: unknown[];
    food?: { mustTry: string[]; days: unknown[] };
    checkedAt?: string;
    fallback?: boolean;
  },
  onLoaded?: (value: {
    hotels: unknown[];
    transport: unknown[];
    food: { mustTry: string[]; days: unknown[] };
    checkedAt: string;
    fallback: boolean;
    sections?: Record<string, { status: SectionStatus; source: "live" | "cache" | "fallback" }>;
  }) => void,
): EnrichState<T> {
  const body = JSON.stringify(input);
  /**
   * A saved trip that already carries this section needs no request at all.
   * This is the "reopen a saved trip costs 0 calls" rule, and it is the initial
   * state rather than an effect, so there is no extra render.
   */
  const savedSection = saved ? sectionFromSaved<T>(kind, saved) : null;
  const savedStatus = saved
    ? ((saved as { sections?: Record<string, SavedSectionState> }).sections?.[
        kind === "hotels" ? "stay" : kind
      ] ?? null)
    : null;
  const [state, setState] = useState<{
    status: SectionStatus | "idle";
    source: "live" | "cache" | "fallback" | null;
    loading: boolean;
    error: string;
    data: T | null;
    estimated: boolean;
  }>(() =>
    savedSection
      ? {
          status: savedStatus?.status ?? "ready",
          source: savedStatus?.source ?? (saved?.fallback ? "fallback" : "live"),
          loading: false,
          error: "",
          data: savedSection,
          estimated: Boolean(saved?.fallback) || savedStatus?.status === "degraded",
        }
      : savedStatus?.status
        ? {
            // The plan was saved with a failed/degraded section. Show its
            // explanation and a retry instead of an empty "load" prompt.
            status: savedStatus.status,
            source: savedStatus.source ?? "fallback",
            loading: false,
            error:
              savedStatus.status === "failed"
                ? "No live result was saved for this section. You can retry it without regenerating the plan."
                : "",
            data: null,
            estimated: savedStatus.status === "degraded",
          }
        : {
            status: "idle",
            source: null,
            loading: false,
            error: "",
            data: null,
            estimated: false,
          },
  );
  const [coolingDown, setCoolingDown] = useState(false);
  const inFlight = useRef(false);

  const start = (isRetry = false) => {
    // Never fire twice: a double click, a strict-mode render or a fast tab
    // switch all reach this guard.
    if (inFlight.current) return;
    if (isRetry && coolingDown) return;
    inFlight.current = true;
    setState((current) => ({ ...current, loading: true, error: "" }));

    sharedEnrichment(JSON.parse(body) as EnrichmentRequest)
      .then((all) => {
        const section = all[kind];
        setState({
          status: section.status,
          source: all.telemetry.cacheHit ? "cache" : section.estimated ? "fallback" : "live",
          loading: false,
          error: "",
          data: sectionOf<T>(kind, all),
          estimated: Boolean(section.estimated),
        });

        // Persist once, so this trip never fetches enrichment twice. An empty
        // answer is not stored.
        const usable =
          all.hotels.options.length || all.transport.options.length || all.food.days.length;
        if (usable && onLoaded) {
          const source = (estimated: boolean): "live" | "cache" | "fallback" =>
            all.telemetry.cacheHit ? "cache" : estimated ? "fallback" : "live";
          onLoaded({
            hotels: all.hotels.options,
            transport: all.transport.options,
            food: { mustTry: all.food.mustTry, days: all.food.days },
            checkedAt: all.checkedAt,
            fallback: all.fallback,
            sections: {
              stay: { status: all.hotels.status, source: source(all.hotels.estimated) },
              transport: {
                status: all.transport.status,
                source: source(all.transport.estimated),
              },
              food: { status: all.food.status, source: source(all.food.estimated) },
            },
          });
        }
      })
      .catch((error) => {
        setState({
          status: "failed",
          source: "fallback",
          loading: false,
          error: errorMessage(error),
          data: null,
          estimated: false,
        });
      })
      .finally(() => {
        inFlight.current = false;
        // A retry locks the button for 30 seconds to stop spam.
        if (isRetry) {
          setCoolingDown(true);
          setTimeout(() => setCoolingDown(false), 30_000);
        }
      });
  };

  return {
    ...state,
    started: savedSection !== null || state.status !== "idle" || state.loading,
    load: () => start(false),
    retry: () => start(true),
    canRetry: !coolingDown,
  };
}

/** Adapt a stored section back to the result shape the cards render. */
function sectionFromSaved<T>(
  kind: "hotels" | "transport" | "food",
  saved: {
    hotels?: unknown[];
    transport?: unknown[];
    food?: { mustTry: string[]; days: unknown[] };
    checkedAt?: string;
    fallback?: boolean;
  },
): T | null {
  if (kind === "hotels") {
    if (!saved.hotels?.length) return null;
    return { options: saved.hotels, sources: [], checkedAt: saved.checkedAt ?? null, note: null } as T;
  }
  if (kind === "transport") {
    if (!saved.transport?.length) return null;
    return { options: saved.transport, sources: [], checkedAt: saved.checkedAt ?? null, note: null } as T;
  }
  if (!saved.food?.days?.length && !saved.food?.mustTry?.length) return null;
  return {
    mustTry: saved.food?.mustTry ?? [],
    days: saved.food?.days ?? [],
    sources: [],
    checkedAt: saved.checkedAt ?? null,
    note: null,
  } as T;
}

function priceText(status: PriceStatus, amount: number | null): string {
  if (status === "na" || amount === null) return "NA";
  const value = formatINR(amount);
  return status === "estimate" ? `~ ${value}` : value;
}

function foodPriceDisplay(place: FoodPlace): {
  primary: string;
  secondary: string | null;
  status: PriceStatus;
} {
  const status = place.priceStatus;
  const localAmount =
    typeof place.priceLocal === "number" && place.priceLocal > 0 ? place.priceLocal : null;
  const localMax =
    typeof place.priceLocalMax === "number" && place.priceLocalMax > 0
      ? place.priceLocalMax
      : null;
  const inrAmount =
    typeof place.priceInr === "number" && place.priceInr > 0 ? place.priceInr : null;
  const inrMax =
    typeof place.priceInrMax === "number" && place.priceInrMax > 0
      ? place.priceInrMax
      : null;
  const legacy =
    typeof place.typicalPrice === "number" && place.typicalPrice > 0
      ? place.typicalPrice
      : null;

  if (status === "na" || (localAmount === null && inrAmount === null && legacy === null)) {
    return { primary: "NA", secondary: null, status: "na" };
  }

  const prefix = status === "estimate" ? "~ " : "";
  if (localAmount !== null && place.currency && place.currency !== "INR") {
    const local = `${prefix}${formatLocalAmount(localAmount, place.currency)}${
      localMax !== null && localMax !== localAmount
        ? `–${formatLocalAmount(localMax, place.currency)}`
        : ""
    }`;
    const inr =
      inrAmount !== null
        ? `about ${formatINR(inrAmount)}${
            inrMax !== null && inrMax !== inrAmount ? `–${formatINR(inrMax)}` : ""
          }`
        : null;
    return { primary: local, secondary: inr ? `(${inr})` : null, status };
  }

  const amount = inrAmount ?? localAmount ?? legacy;
  return {
    primary: amount === null ? "NA" : `${prefix}${formatINR(amount)}`,
    secondary: null,
    status,
  };
}

function statusChip(status: PriceStatus) {
  if (status === "found") {
    return "border-success/40 bg-success-soft text-success";
  }
  if (status === "estimate") {
    return "border-ink/40 bg-sun text-ink";
  }
  return "border-ink/20 bg-paper text-muted";
}

function statusLabel(status: PriceStatus): string {
  if (status === "found") return "found";
  if (status === "estimate") return "approx.";
  return "NA";
}

/**
 * Print a guest score the way the source wrote it. MakeMyTrip uses both a
 * 5-point and a 10-point scale, and some hotels are scored to two decimals
 * ("4.57 out of 5"), so keep that precision instead of rounding to 4.6.
 */
function formatRating(value: number, scale: number | null | undefined): string {
  const text = Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
  if (scale === 5 || scale === 10) return `${text}/${scale}`;
  return text;
}

function SectionMessage({
  title,
  text,
  onRetry,
  canRetry = true,
}: {
  title: string;
  text: string;
  onRetry: () => void;
  canRetry?: boolean;
}) {
  return (
    <div className="rounded-2xl border-2 border-ink bg-paper p-4">
      <p className="flex items-center gap-2 text-xs font-bold text-ink">
        <AlertTriangle className="h-4 w-4 text-warning" aria-hidden="true" />
        {title}
      </p>
      <p className="mt-1 text-[11px] leading-relaxed text-muted">{text}</p>
      <button
        type="button"
        onClick={onRetry}
        disabled={!canRetry}
        className="btn-secondary mt-3 text-[11px] disabled:opacity-50"
      >
        <RefreshCw className="h-3 w-3" aria-hidden="true" />
        {canRetry ? "Retry" : "Retry in a moment"}
      </button>
    </div>
  );
}

/** Shown when a section came from the deterministic cost table. */
function EstimateBadge({ what }: { what: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-ink/40 bg-sun px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-ink">
      <Info className="h-2.5 w-2.5" aria-hidden="true" />
      {what} estimates
    </span>
  );
}

function LiveSourceBadge({
  source,
  estimated,
}: {
  source: "live" | "cache" | "fallback" | null;
  estimated: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-ink/20 bg-paper px-2 py-0.5 text-[9px] font-semibold text-muted">
      <Info className="h-2.5 w-2.5" aria-hidden="true" />
      Based on {estimated ? "estimates" : sourceLabel(source)}
    </span>
  );
}

/** Only failed/degraded/missing sections offer a manual refresh. */
function RefreshButton({
  onRetry,
  canRetry,
  label = "Refresh live data",
}: {
  onRetry: () => void;
  canRetry: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onRetry}
      disabled={!canRetry}
      className="btn-secondary px-2.5 py-1 text-[10px] disabled:opacity-50"
    >
      <RefreshCw className="h-3 w-3" aria-hidden="true" />
      {canRetry ? label : "Retry in a moment"}
    </button>
  );
}

/**
 * The prompt shown when a saved trip predates preloaded enrichment. New plans
 * always carry the sections, so this is only a legacy fallback and never
 * fires a request by itself.
 */
function LoadPrompt({
  what,
  onLoad,
}: {
  what: string;
  onLoad: () => void;
}) {
  return (
    <div className="rounded-2xl border-2 border-dashed border-ink/25 bg-paper/60 p-4">
      <p className="text-[11px] leading-relaxed text-muted">
        {what} were not saved with this trip. Load them once; the result is saved
        with the plan so reopening it costs no request.
      </p>
      <button type="button" onClick={onLoad} className="btn-secondary mt-2 text-[11px]">
        <RefreshCw className="h-3 w-3" aria-hidden="true" />
        Load and save live details
      </button>
    </div>
  );
}

function SkeletonCards({ count = 3 }: { count?: number }) {
  return (
    <div className="grid gap-2.5 sm:grid-cols-3" aria-label="Loading live details">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="glass-soft h-48 p-4">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="mt-3 h-5 w-40" />
          <Skeleton className="mt-3 h-16" />
          <Skeleton className="mt-3 h-7 w-28" />
        </div>
      ))}
    </div>
  );
}

function setBudgetLine(
  plan: TripPlan,
  match: RegExp,
  groupTotal: number,
  perPerson: number,
  status: PriceStatus,
): TripPlan {
  const index = plan.budget.lines.findIndex((line) => match.test(line.category));
  if (index === -1) return plan;

  const kind: "verified" | "estimate" = status === "found" ? "verified" : "estimate";
  const lines = plan.budget.lines.map((line, lineIndex) =>
    lineIndex === index
      ? {
          ...line,
          perPerson: { amount: Math.round(perPerson), currency: "INR" as const, kind },
          groupTotal: { amount: Math.round(groupTotal), currency: "INR" as const, kind },
          priceStatus: status,
        }
      : line,
  );

  return {
    ...plan,
    budget: recalculateBudget({ ...plan.budget, lines }),
  };
}

function nightsFor(plan: TripPlan): number {
  return Math.max(1, plan.facts.days - 1);
}

function durationMinutes(value: string | null): number {
  if (!value) return Number.POSITIVE_INFINITY;
  const hours = /(\d+)\s*h/i.exec(value);
  const minutes = /(\d+)\s*m/i.exec(value);
  return (hours ? Number(hours[1]) * 60 : 0) + (minutes ? Number(minutes[1]) : 0) || Number.POSITIVE_INFINITY;
}

export function HotelsSection({
  plan,
  request,
  onPlanChange,
  onEnrichmentLoaded,
}: {
  plan: TripPlan;
  request: TripRequest;
  onPlanChange: (plan: TripPlan) => void;
  /** Persist once, so this trip never fetches enrichment twice. */
  onEnrichmentLoaded?: (value: SavedEnrichment) => void;
}) {
  const input = enrichmentRequestFor(plan, request);
  const { loading, error, data, retry, load, started, estimated, canRetry, status, source } =
    useEnrichment<HotelsResult>(
      "hotels",
      input,
      plan.enrichment,
      onEnrichmentLoaded
        ? (value) => onEnrichmentLoaded(value as SavedEnrichment)
        : undefined,
    );
  const selection = savedSelection(plan);
  const sectionState = savedSectionState(plan, "stay");
  const [tier, setTier] = useState<"Budget" | "Best value" | "Comfort">(() => {
    const savedHotels = (plan.enrichment?.hotels ?? []) as { tier?: string }[];
    const savedTier =
      selection?.hotelIndex !== null && selection?.hotelIndex !== undefined
        ? savedHotels[selection.hotelIndex]?.tier
        : null;
    return savedTier === "Budget" || savedTier === "Comfort" ? savedTier : "Best value";
  });

  const options = data?.options ?? [];
  const recommended =
    selection?.hotelIndex !== null && selection?.hotelIndex !== undefined
      ? options[selection.hotelIndex] ?? null
      : null;
  const chosen =
    options.find((option) => option.tier === tier) ?? recommended ?? options[0] ?? null;

  function choose(option: HotelOption) {
    setTier(option.tier);
    const people = Math.max(1, plan.facts.travellers);
    const stayNights = nightsFor(plan);
    const total =
      option.totalForStay ??
      (option.pricePerNight !== null ? option.pricePerNight * stayNights : null);
    const tierKey = tierFor(plan.budget.style);
    const range = HOTEL_NIGHT_RANGE[tierKey];
    const estimate = Math.round((range.low + range.high) / 2);

    let next: TripPlan = {
      ...plan,
      accommodation: [
        {
          name: option.name,
          area: option.area ?? plan.destination.region,
          style: option.tier,
          pricePerNight: {
            amount: option.pricePerNight ?? estimate,
            currency: "INR",
            kind:
              option.pricePerNight !== null && option.priceStatus === "found"
                ? ("verified" as const)
                : ("estimate" as const),
          },
          why:
            option.reviewHighlights.join(" · ") ||
            "Chosen from live search results. Confirm the details before booking.",
        },
        ...plan.accommodation.filter((stay) => stay.name !== option.name),
      ].slice(0, 3),
      days: plan.days.map((day) => ({
        ...day,
        items: day.items.map((item) =>
          item.type === "stay"
            ? { ...item, place: option.name, tip: `Check in at ${option.name}.` }
            : item,
        ),
      })),
    };

    if (total !== null) {
      next = setBudgetLine(
        next,
        /accommodation|stay|hotel/i,
        total,
        total / people,
        option.priceStatus,
      );
    }

    if (next.enrichment) {
      next = {
        ...next,
        enrichment: {
          ...next.enrichment,
          selection: {
            ...(next.enrichment.selection ?? {}),
            hotelIndex: options.indexOf(option),
          },
        },
      };
    }

    onPlanChange(next);
  }

  return (
    <PlanSection
      id="stay"
      title="Where to stay"
      subtitle="Live hotel options when Tavily finds them. Prices are never invented."
      icon={BedDouble}
      action={
        data?.checkedAt ? (
          <span className="text-[10px] text-muted">checked {formatDate(data.checkedAt)}</span>
        ) : null
      }
    >
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        {estimated ? <EstimateBadge what="Stay" /> : null}
        {started ? <LiveSourceBadge source={source ?? sectionState?.source ?? null} estimated={estimated} /> : null}
        {selection?.budgetAdjusted && recommended ? (
          <span className="rounded-full border border-ink/30 bg-sun px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-ink">
            Recommended for your budget
          </span>
        ) : null}
        {started && (estimated || status === "degraded" || status === "failed") ? (
          <RefreshButton onRetry={retry} canRetry={canRetry} />
        ) : null}
      </div>
      {!started ? (
        <LoadPrompt what="Live hotel options" onLoad={load} />
      ) : loading ? (
        <div>
          <p className="mb-2 flex items-center gap-2 text-[11px] text-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            Finding hotels…
          </p>
          <SkeletonCards />
        </div>
      ) : error ? (
        <SectionMessage
          title="Live hotel details unavailable"
          text={error}
          onRetry={retry}
          canRetry={canRetry}
        />
      ) : options.length ? (
        <>
          {data?.note ? <p className="mb-3 text-[10px] text-muted">{data.note}</p> : null}
          <div className="grid gap-2.5 sm:grid-cols-3">
            {options.map((option) => {
              const selected = chosen?.tier === option.tier;
              return (
                <article
                  key={`${option.tier}-${option.name}`}
                  className={`flex flex-col rounded-2xl border-2 p-3 transition ${
                    selected ? "border-ink bg-sun/40" : "border-ink/20 bg-paper"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded-full bg-primary px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-primary-foreground">
                      {option.tier}
                    </span>
                    <span className={`rounded-full border px-1.5 py-0.5 text-[9px] font-semibold ${statusChip(option.priceStatus)}`}>
                      {statusLabel(option.priceStatus)}
                    </span>
                  </div>
                  {recommended?.name === option.name ? (
                    <p className="mt-1.5 rounded-lg bg-success-soft px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-success">
                      Fits your budget
                    </p>
                  ) : null}
                  <h3 className="mt-2 text-sm font-bold leading-snug text-ink">{option.name}</h3>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-muted">
                    {option.stars ? (
                      <span
                        className="inline-flex items-center gap-0.5"
                        title={`${option.stars}-star hotel`}
                      >
                        {Array.from({ length: Math.min(5, option.stars) }).map((_, index) => (
                          <Star key={index} className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" />
                        ))}
                        <span className="ml-0.5 font-semibold text-ink/70">
                          {option.stars}-star
                        </span>
                      </span>
                    ) : null}
                    {option.guestRating !== null ? (
                      <span className="rounded-full bg-success-soft px-1.5 py-0.5 font-semibold text-success">
                        {/* Print the score on the scale the source used: a 4/5
                            must not be shown as "4.0" out of 10. Keep the
                            source's own precision, so 4.57 stays 4.57. */}
                        {formatRating(option.guestRating, option.ratingScale)}
                        {option.reviewCount !== null
                          ? ` · ${option.reviewCount} reviews`
                          : ""}
                      </span>
                    ) : option.ratingLabel ? (
                      // MakeMyTrip also prints a band word with no number.
                      <span className="rounded-full bg-success-soft px-1.5 py-0.5 font-semibold text-success">
                        {option.ratingLabel}
                        {option.reviewCount !== null
                          ? ` · ${option.reviewCount} reviews`
                          : ""}
                      </span>
                    ) : null}
                  </div>
                  {option.area ? (
                    <p className="mt-1 flex items-center gap-1 text-[10px] text-muted">
                      <MapPin className="h-3 w-3" aria-hidden="true" />
                      {option.area}
                    </p>
                  ) : null}

                  <p className="mt-2 text-sm font-extrabold text-ink">
                    {priceText(option.priceStatus, option.pricePerNight)}
                    <span className="ml-1 text-[10px] font-normal text-muted">/ night</span>
                  </p>
                  <p className="text-[10px] text-muted">
                    {option.totalForStay !== null && option.priceStatus !== "na"
                      ? `${formatINR(option.totalForStay)} for ${nightsFor(plan)} nights${
                          option.taxesAndFees === null || option.taxesAndFees === undefined
                            ? " · before taxes"
                            : ""
                        }`
                      : "Total: NA"}
                  </p>
                  {option.taxesAndFees !== null && option.taxesAndFees !== undefined ? (
                    <p className="text-[10px] text-muted">
                      Taxes &amp; fees: {formatINR(option.taxesAndFees)}
                    </p>
                  ) : null}

                  {option.amenities.length ? (
                    <p className="mt-2 text-[10px] text-muted">{option.amenities.slice(0, 3).join(" · ")}</p>
                  ) : null}
                  {option.reviewHighlights.length ? (
                    <ul className="mt-2 space-y-1 text-[10px] leading-relaxed text-muted">
                      {option.reviewHighlights.slice(0, 3).map((highlight) => (
                        <li key={highlight}>• {highlight}</li>
                      ))}
                    </ul>
                  ) : null}

                  <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3">
                    <a
                      href={option.bookingUrl ?? MAKE_MY_TRIP_URLS.hotels}
                      target="_blank"
                      rel="noopener noreferrer sponsored"
                      className="btn-secondary px-2.5 py-1.5 text-[10px]"
                    >
                      {option.bookingUrlKind === "hotel"
                        ? "Book on MakeMyTrip"
                        : option.bookingUrlKind === "search"
                          ? "Search on MakeMyTrip"
                          : option.bookingUrl?.includes("makemytrip")
                            ? "Book on MakeMyTrip"
                            : "View deal"}
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      onClick={() => choose(option)}
                      aria-pressed={selected}
                      className="chip text-[10px]"
                    >
                      {selected ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
                      Choose this hotel
                    </button>
                  </div>
                  <p className="mt-2 text-[9px] text-muted">
                    Source · {option.sourceName ?? "NA"}
                    {option.checkedAt ? ` · checked ${formatDate(option.checkedAt)}` : ""}
                  </p>
                </article>
              );
            })}
          </div>
          <p className="mt-3 text-[10px] leading-relaxed text-muted">
            Prices seen on {formatDate(data?.checkedAt ?? new Date().toISOString())}. Please confirm
            on the booking site before paying. WanderWise doesn&apos;t sell tickets.
          </p>
        </>
      ) : (
        <div className="rounded-2xl border-2 border-ink bg-paper p-4">
          <p className="text-xs font-semibold text-ink">
            We couldn&apos;t find live hotel prices for this trip.
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            {data?.note ?? "Keep the approximate estimates below and check MakeMyTrip yourself."}
          </p>
          <a
            href={hotelListingUrl(plan)}
            target="_blank"
            rel="noopener noreferrer sponsored"
            className="btn-secondary mt-3 text-[11px]"
          >
            Search on MakeMyTrip
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {plan.accommodation.map((stay) => (
              <div key={stay.name} className="rounded-xl bg-white/60 p-2.5">
                <p className="text-[11px] font-bold text-ink">{stay.name}</p>
                <p className="text-[10px] text-muted">{stay.area}</p>
                <p className="mt-1 text-[10px] font-semibold text-ink">
                  ~ {formatINR(stay.pricePerNight.amount)} / night
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </PlanSection>
  );
}

function modeIcon(mode: "Train" | "Bus" | "Flight") {
  if (mode === "Train") return TrainFront;
  if (mode === "Bus") return Bus;
  return Plane;
}

export function TransportDetailsSection({
  plan,
  request,
  onPlanChange,
  onEnrichmentLoaded,
}: {
  plan: TripPlan;
  request: TripRequest;
  onPlanChange: (plan: TripPlan) => void;
  onEnrichmentLoaded?: (value: SavedEnrichment) => void;
}) {
  const input = enrichmentRequestFor(plan, request);
  const { loading, error, data, retry, load, started, estimated, canRetry, status, source } =
    useEnrichment<TransportResult>(
      "transport",
      input,
      plan.enrichment,
      onEnrichmentLoaded
        ? (value) => onEnrichmentLoaded(value as SavedEnrichment)
        : undefined,
    );
  const selection = savedSelection(plan);
  const sectionState = savedSectionState(plan, "transport");

  const options = data?.options ?? [];
  const outbound = options.filter((option) => option.direction === "outbound");
  const returns = options.filter((option) => option.direction === "return");

  const [outboundKey, setOutboundKey] = useState<string | null>(() => {
    const saved = selection?.outboundIndex;
    if (saved === null || saved === undefined) return null;
    const option = options[saved];
    if (!option) return null;
    const index = outbound.indexOf(option);
    return index >= 0 ? `${option.direction}-${index}-${option.name}` : null;
  });
  const [returnKey, setReturnKey] = useState<string | null>(() => {
    const saved = selection?.returnIndex;
    if (saved === null || saved === undefined) return null;
    const option = options[saved];
    if (!option) return null;
    const index = returns.indexOf(option);
    return index >= 0 ? `${option.direction}-${index}-${option.name}` : null;
  });
  const cheapestFare = Math.min(
    ...options.map((option) => option.fare ?? Number.POSITIVE_INFINITY),
  );
  const fastest = Math.min(...outbound.map((option) => durationMinutes(option.duration)));
  const recommendedOutbound =
    selection?.outboundIndex !== null && selection?.outboundIndex !== undefined
      ? options[selection.outboundIndex] ?? null
      : null;
  const recommendedReturn =
    selection?.returnIndex !== null && selection?.returnIndex !== undefined
      ? options[selection.returnIndex] ?? null
      : null;

  function keyFor(option: TransportOption, index: number): string {
    return `${option.direction}-${index}-${option.name}`;
  }

  function choose(option: TransportOption, index: number) {
    if (option.direction === "outbound") setOutboundKey(keyFor(option, index));
    else setReturnKey(keyFor(option, index));

    const people = Math.max(1, plan.facts.travellers);
    const tierKey = tierFor(plan.budget.style);
    const modeRange =
      TRANSPORT_COST_RANGE[tierKey][
        option.mode as keyof (typeof TRANSPORT_COST_RANGE)[typeof tierKey]
      ] ?? TRANSPORT_COST_RANGE[tierKey].Train;
    const estimate = Math.round((modeRange.low + modeRange.high) / 2);
    const cost = option.fare ?? estimate;
    const leg = {
      mode: option.mode,
      duration: option.duration ?? "See provider",
      cost: {
        amount: cost,
        currency: "INR",
        kind: option.fare !== null ? ("verified" as const) : ("estimate" as const),
      },
      notes: `${option.name}${option.number ? ` (${option.number})` : ""} · ${
        option.sourceName ?? "source"
      } · checked ${option.checkedAt ? formatDate(option.checkedAt) : "recently"}`,
    };

    let next: TripPlan = {
      ...plan,
      transport: {
        ...plan.transport,
        ...(option.direction === "outbound"
          ? { toDestination: leg }
          : { fromDestination: leg }),
      },
    };

    const selected = [outboundKey, returnKey].filter(Boolean).length;
    const totalFare =
      cost * people * (selected === 0 ? 1 : option.direction === "outbound" && !returnKey && request.travelType === "Round Trip" ? 2 : 1);
    next = setBudgetLine(
      next,
      /transport|travel/i,
      totalFare,
      totalFare / people,
      option.fare !== null ? "found" : "estimate",
    );
    if (next.enrichment) {
      next = {
        ...next,
        enrichment: {
          ...next.enrichment,
          selection: {
            ...(next.enrichment.selection ?? {}),
            ...(option.direction === "outbound"
              ? { outboundIndex: options.indexOf(option) }
              : { returnIndex: options.indexOf(option) }),
          },
        },
      };
    }
    onPlanChange(next);
  }

  return (
    <PlanSection
      id="transport"
      title="Transport details"
      subtitle="Real train, bus and flight options when live search finds them. Local transport stays below."
      icon={Bus}
      action={
        data?.checkedAt ? (
          <span className="text-[10px] text-muted">checked {formatDate(data.checkedAt)}</span>
        ) : null
      }
    >
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        {estimated ? <EstimateBadge what="Transport" /> : null}
        {started ? <LiveSourceBadge source={source ?? sectionState?.source ?? null} estimated={estimated} /> : null}
        {selection?.budgetAdjusted ? (
          <span className="rounded-full border border-ink/30 bg-sun px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-ink">
            Cheapest option fits your budget
          </span>
        ) : null}
        {started && (estimated || status === "degraded" || status === "failed") ? (
          <RefreshButton onRetry={retry} canRetry={canRetry} />
        ) : null}
      </div>
      {!started ? (
        <LoadPrompt what="Live transport options" onLoad={load} />
      ) : loading ? (
        <div>
          <p className="mb-2 flex items-center gap-2 text-[11px] text-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            Comparing routes…
          </p>
          <SkeletonCards count={2} />
        </div>
      ) : error ? (
        <SectionMessage
          title="Live transport details unavailable"
          text={error}
          onRetry={retry}
          canRetry={canRetry}
        />
      ) : options.length ? (
        <>
          {data?.note ? <p className="mb-2 text-[10px] text-muted">{data.note}</p> : null}
          {[
            { label: "Getting there", list: outbound, selected: outboundKey, direction: "outbound" as const },
            ...(returns.length
              ? [{ label: "Getting back", list: returns, selected: returnKey, direction: "return" as const }]
              : []),
          ].map((group) => (
            <div key={group.label} className="mb-4 last:mb-0">
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-muted">
                {group.label}
              </p>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-border text-[9px] uppercase tracking-wide text-muted">
                      <th className="py-1.5 font-semibold">Mode</th>
                      <th className="py-1.5 font-semibold">Name</th>
                      <th className="py-1.5 font-semibold">Depart</th>
                      <th className="py-1.5 font-semibold">Arrive</th>
                      <th className="py-1.5 font-semibold">Duration</th>
                      <th className="py-1.5 text-right font-semibold">Price</th>
                      <th className="py-1.5 text-right font-semibold">Choose</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.list.map((option, index) => {
                      const Icon = modeIcon(option.mode);
                      const key = keyFor(option, index);
                      const selected = group.selected === key;
                      const tags = [];
                      if (option.fare !== null && option.fare === cheapestFare) tags.push("Cheapest");
                      if (
                        group.direction === "outbound" &&
                        durationMinutes(option.duration) === fastest
                      ) {
                        tags.push("Fastest");
                      }
                      const recommended =
                        option ===
                        (group.direction === "outbound"
                          ? recommendedOutbound
                          : recommendedReturn);
                      if (recommended) tags.push("Recommended");
                      return (
                        <tr key={key} className="border-b border-border last:border-0">
                          <td className="py-2 pr-2">
                            <span className="inline-flex items-center gap-1 font-semibold text-ink">
                              <Icon className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                              {option.mode}
                            </span>
                          </td>
                          <td className="py-2 pr-2">
                            <span className="font-semibold text-ink">{option.name}</span>
                            {option.number ? <span className="block text-[9px] text-muted">{option.number}</span> : null}
                            {tags.length ? (
                              <span className="mt-0.5 flex flex-wrap gap-1">
                                {tags.map((tag) => (
                                  <span key={tag} className="rounded-full border border-ink/30 bg-sun px-1.5 py-0.5 text-[8px] font-bold text-ink">
                                    {tag}
                                  </span>
                                ))}
                              </span>
                            ) : null}
                          </td>
                          <td className="py-2 pr-2 text-muted">{option.departure ?? "NA"}</td>
                          <td className="py-2 pr-2 text-muted">{option.arrival ?? "NA"}</td>
                          <td className="py-2 pr-2 text-muted">{option.duration ?? "NA"}</td>
                          <td className="py-2 pr-2 text-right font-semibold text-ink">
                            {option.fare !== null ? formatINR(option.fare) : "NA"}
                            {option.fares.length ? (
                              <span className="block text-[9px] font-normal text-muted">
                                {option.fares
                                  .slice(0, 3)
                                  .map((fare) => `${fare.travelClass}: ${fare.price ? formatINR(fare.price) : "NA"}`)
                                  .join(" · ")}
                              </span>
                            ) : null}
                          </td>
                          <td className="py-2 text-right">
                            <div className="flex justify-end gap-1.5">
                              <a
                                href={option.bookingUrl ?? MAKE_MY_TRIP_URLS.trains}
                                target="_blank"
                                rel="noopener noreferrer sponsored"
                                className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[9px] font-semibold text-ink hover:bg-white"
                              >
                                Book
                                <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                              </a>
                              <button
                                type="button"
                                onClick={() => choose(option, index)}
                                aria-pressed={selected}
                                className="rounded-lg border border-border px-2 py-1 text-[9px] font-semibold text-primary hover:bg-accent-soft"
                              >
                                {selected ? "Chosen" : "Choose"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
          <p className="mt-2 text-[10px] leading-relaxed text-muted">
            Prices seen on {formatDate(data?.checkedAt ?? new Date().toISOString())}. Confirm fares
            and availability on the booking site. WanderWise doesn&apos;t sell tickets.
          </p>
        </>
      ) : (
        <div className="rounded-2xl border-2 border-ink bg-paper p-4">
          <p className="text-xs font-semibold text-ink">
            We couldn&apos;t find live transport options for this trip.
          </p>
          <p className="mt-1 text-[11px] text-muted">
            {data?.note ?? "Search on MakeMyTrip to compare trains, buses and flights."}
          </p>
          <a
            href={MAKE_MY_TRIP_URLS.trains}
            target="_blank"
            rel="noopener noreferrer sponsored"
            className="btn-secondary mt-3 text-[11px]"
          >
            Search on MakeMyTrip
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>
      )}

      <div className="mt-4">
        <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Local transport per day</p>
        <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
          {plan.transport.local.map((day) => (
            <div key={day.day} className="rounded-xl border border-border p-2.5 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-ink">Day {day.day} · {day.mode}</span>
                <span className="inline-flex items-center gap-1 text-muted">
                  {formatINR(day.cost.amount)}
                  <span className={`rounded-full border px-1.5 py-0.5 text-[8px] font-semibold ${statusChip(day.cost.kind === "verified" ? "found" : "estimate")}`}>
                    {day.cost.kind === "verified" ? "found" : "estimate"}
                  </span>
                </span>
              </div>
              <p className="mt-0.5 text-muted">{day.notes}</p>
            </div>
          ))}
        </div>
      </div>
    </PlanSection>
  );
}

function PlaceCell({
  label,
  place,
}: {
  label: string;
  place: FoodPlace | null;
}) {
  if (!place) {
    return (
      <div className="rounded-xl bg-white/55 p-2.5">
        <p className="text-[9px] font-bold uppercase tracking-wide text-muted">{label}</p>
        <p className="mt-0.5 text-[11px] text-muted">NA — we couldn&apos;t confirm a place.</p>
      </div>
    );
  }

  const maps = place.mapsLink ? safeHttpUrl(place.mapsLink) : null;
  const price = foodPriceDisplay(place);
  const level = priceLevelChip(place.priceLevel);
  const tags = place.tags ?? [];
  const repeated =
    /repeat visit/i.test(tags.join(" ")) ||
    place.famousFor.some((item) => /repeat visit/i.test(item));
  const dishStop = /local dish stop/i.test(tags.join(" ")) || /local dish stop/i.test(place.famousFor.join(" "));
  const sourceLabel =
    place.source === "general" ? "Local dish suggestion" : place.sourceName ?? "NA";

  return (
    <div className="rounded-xl bg-white/55 p-2.5">
      <div className="flex items-start justify-between gap-1.5">
        <p className="text-[9px] font-bold uppercase tracking-wide text-muted">{label}</p>
        <span
          className={`rounded-full px-1.5 py-0.5 text-[8px] font-semibold ${
            place.vegFriendly === "yes"
              ? "bg-emerald-50 text-emerald-700"
              : place.vegFriendly === "no"
                ? "bg-red-50 text-red-700"
                : "bg-slate-50 text-slate-500"
          }`}
        >
          {place.vegFriendly === "yes" ? "veg" : place.vegFriendly === "no" ? "non-veg" : "veg?"}
        </span>
      </div>
      <p className="mt-0.5 text-[11px] font-semibold leading-snug text-ink">
        {place.name}
        {repeated ? (
          <span className="ml-1.5 rounded-full border border-ink/20 bg-card px-1.5 py-0.5 text-[9px] font-semibold text-muted">
            Repeat visit
          </span>
        ) : null}
        {dishStop ? (
          <span className="ml-1.5 rounded-full border border-ink/20 bg-card px-1.5 py-0.5 text-[9px] font-semibold text-muted">
            Local dish stop
          </span>
        ) : null}
      </p>
      <p className="text-[10px] text-muted">
        {[place.type, place.area, place.cuisine].filter(Boolean).join(" · ")}
      </p>
      {typeof place.rating === "number" ? (
        <p className="mt-1">
          <span className="rounded-full bg-success-soft px-1.5 py-0.5 text-[9px] font-semibold text-success">
            {place.rating}
            {typeof place.ratingCount === "number" ? ` · ${place.ratingCount} ratings` : ""}
          </span>
        </p>
      ) : null}
      {place.famousFor.length ? (
        <p className="mt-0.5 text-[10px] text-muted">
          Try: {place.famousFor.filter((item) => !/repeat visit/i.test(item)).join(", ")}
        </p>
      ) : null}
      <p className="mt-1 text-[10px] font-semibold text-ink">
        {price.primary}
        {price.secondary ? (
          <span className="ml-1 font-normal text-muted">{price.secondary}</span>
        ) : null}
        {place.priceUnit ? ` ${place.priceUnit}` : ""}
        <span className={`ml-1 rounded-full border px-1 py-0.5 text-[8px] font-semibold ${statusChip(price.status)}`}>
          {statusLabel(price.status)}
        </span>
        {level ? (
          <span className="ml-1 rounded-full border border-ink/20 bg-card px-1 py-0.5 text-[8px] font-semibold text-muted">
            {level}
          </span>
        ) : null}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-1.5">
        {maps ? (
          <a
            href={maps}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[9px] font-semibold text-primary hover:underline"
          >
            {place.source === "google_places" ? "View on Google Maps" : "Open in Maps"}
            <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
          </a>
        ) : null}
        {place.sourceUrl ? (
          <a
            href={place.sourceUrl}
            target="_blank"
            rel="noopener noreferrer sponsored"
            className="text-[9px] text-muted hover:text-primary"
          >
            {place.sourceName ?? sourceHost(place.sourceUrl)}
          </a>
        ) : null}
      </div>
      <p className="mt-1 text-[9px] text-muted">
        Source · {sourceLabel}
        {place.checkedAt ? ` · checked ${formatDate(place.checkedAt)}` : ""}
      </p>
    </div>
  );
}

export function FoodDetailsSection({
  plan,
  request,
  onPlanChange,
  onEnrichmentLoaded,
}: {
  plan: TripPlan;
  request: TripRequest;
  onPlanChange: (plan: TripPlan) => void;
  onEnrichmentLoaded?: (value: SavedEnrichment) => void;
}) {
  const input = enrichmentRequestFor(plan, request);
  const { loading, error, data, retry, load, started, estimated, canRetry, status, source } =
    useEnrichment<FoodResult>(
      "food",
      input,
      plan.enrichment,
      onEnrichmentLoaded
        ? (value) => onEnrichmentLoaded(value as SavedEnrichment)
        : undefined,
    );
  const sectionState = savedSectionState(plan, "food");
  const appliedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!data || !data.days.length) return;
    const key = `${plan.id}-${data.checkedAt}-${data.days.length}`;
    if (appliedRef.current === key) return;
    appliedRef.current = key;

    let next: TripPlan = {
      ...plan,
      food: {
        ...plan.food,
        perDay: plan.food.perDay.map((day) => {
          const live = data.days.find((item) => item.day === day.day);
          if (!live) return day;
          return {
            ...day,
            breakfast: live.breakfast?.name ?? day.breakfast,
            lunch: live.lunch?.name ?? day.lunch,
            dinner: live.dinner?.name ?? day.dinner,
            snacks: live.snacks?.name ?? day.snacks,
          };
        }),
      },
      days: plan.days.map((day) => {
        const live = data.days.find((item) => item.day === day.day);
        if (!live) return day;
        const names = [live.breakfast, live.lunch, live.dinner, live.snacks]
          .filter((place): place is FoodPlace => Boolean(place))
          .map((place) => place.name);
        let cursor = 0;
        return {
          ...day,
          items: day.items.map((item) => {
            if (item.type !== "food" || cursor >= names.length) return item;
            const name = names[cursor];
            cursor += 1;
            return { ...item, place: name };
          }),
        };
      }),
    };

    const stats = foodPriceStats(data.days);
    if (stats.count >= 3 && stats.medianInr !== null) {
      const perPerson = Math.round(stats.medianInr * 3 * plan.facts.days);
      const group = perPerson * Math.max(1, plan.facts.travellers);
      next = setBudgetLine(next, /food|meal/i, group, perPerson, "found");
    }

    onPlanChange(next);
  }, [data, plan, onPlanChange]);

  const mustTry = data?.mustTry ?? [];
  const foreignCurrency =
    data?.days
      .flatMap((day) => [day.breakfast, day.lunch, day.dinner, day.snacks])
      .map((place) => place?.currency)
      .find((currency) => currency && currency !== "INR") ?? null;
  const hasGoogleFood =
    data?.days.some((day) =>
      [day.breakfast, day.lunch, day.dinner, day.snacks].some(
        (place) => place?.source === "google_places",
      ),
    ) ?? false;

  return (
    <PlanSection
      id="food"
      title="Food plan"
      subtitle="Real places from live search when available, with honest NA labels."
      icon={Utensils}
      action={
        data?.checkedAt ? (
          <span className="text-[10px] text-muted">checked {formatDate(data.checkedAt)}</span>
        ) : null
      }
    >
      {request.health?.allergies ? (
        <p className="mb-3 rounded-xl border-2 border-warning/40 bg-warning-soft px-3 py-2 text-[10px] leading-relaxed text-warning">
          Allergy note: please ask the restaurant about cross-contamination. We never claim a place
          is allergy-safe.
        </p>
      ) : null}
      {foreignCurrency ? (
        <p className="mb-2 text-[10px] leading-relaxed text-muted">
          Prices are in {foreignCurrency}, converted to rupees for your budget.
        </p>
      ) : null}

      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        {estimated ? <EstimateBadge what="Food" /> : null}
        {started ? <LiveSourceBadge source={source ?? sectionState?.source ?? null} estimated={estimated} /> : null}
        {started && (estimated || status === "degraded" || status === "failed") ? (
          <RefreshButton onRetry={retry} canRetry={canRetry} />
        ) : null}
      </div>
      {!started ? (
        <LoadPrompt what="Live restaurant suggestions" onLoad={load} />
      ) : loading ? (
        <div>
          <p className="mb-2 flex items-center gap-2 text-[11px] text-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            Searching places to eat…
          </p>
          <SkeletonCards count={2} />
        </div>
      ) : error ? (
        <SectionMessage
          title="Live food details unavailable"
          text={error}
          onRetry={retry}
          canRetry={canRetry}
        />
      ) : data && (data.days.length || mustTry.length) ? (
        <>
          {mustTry.length ? (
            <div className="mb-4 rounded-2xl border-2 border-ink bg-sun/40 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-ember">Local must-try</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {mustTry.map((dish) => (
                  <span key={dish} className="rounded-full bg-white/70 px-2 py-0.5 text-[10px] font-medium text-ink">
                    {dish}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          <div className="space-y-2">
            {data.days.map((day) => (
              <div key={day.day} className="rounded-2xl border border-border bg-white/40 p-3">
                <p className="text-xs font-bold text-ink">Day {day.day}</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <PlaceCell label="Breakfast" place={day.breakfast} />
                  <PlaceCell label="Lunch" place={day.lunch} />
                  <PlaceCell label="Dinner" place={day.dinner} />
                  <PlaceCell label="Snacks" place={day.snacks} />
                </div>
              </div>
            ))}
          </div>

          <p className="mt-3 text-[10px] leading-relaxed text-muted">
            Prices seen on {data.checkedAt ? formatDate(data.checkedAt) : "recently"}. Confirm with
            the restaurant before paying.
          </p>
          {hasGoogleFood ? (
            <p className="mt-1 text-[10px] leading-relaxed text-muted">
              Place data from Google Maps. Ratings and review counts are shown as returned by
              Google Places and can change.
            </p>
          ) : null}
        </>
      ) : (
        <div className="rounded-2xl border-2 border-ink bg-paper p-4">
          <p className="text-xs font-semibold text-ink">
            We couldn&apos;t find live food places for this trip.
          </p>
          <p className="mt-1 text-[11px] text-muted">
            {data?.note ?? "Keep the meal ideas above — prices are still estimates."}
          </p>
          <button type="button" onClick={retry} className="btn-secondary mt-3 text-[11px]">
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            Retry
          </button>
        </div>
      )}
    </PlanSection>
  );
}
