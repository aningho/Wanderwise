"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  BookOpen,
  BookmarkPlus,
  CalendarDays,
  Check,
  Clock,
  CloudRain,
  Copy,
  ExternalLink,
  Info,
  Map as MapIcon,
  MapPin,
  Printer,
  RefreshCw,
  Share2,
  Shuffle,
  Sparkles,
  Ticket,
  TriangleAlert,
  Users,
  Wand2,
  X,
} from "lucide-react";

import { runDiscover, runEnhance, runPlan, runWhatIf, surpriseRequest } from "@/lib/client/api";
import { getTripTargets } from "@/lib/ai/trip-targets";
import { computeBudget, computationToBudget } from "@/lib/budget/compute";
import {
  foodPriceStats,
  selectBudgetOptions,
  selectedHotelPrice,
  selectedTransportFare,
  type OptionSelection,
} from "@/lib/budget/select";
import type { CleanFoodDay, CleanHotel, CleanTransport } from "@/lib/enrichment/sanitize";
import { resolveDestinationCountry } from "@/lib/geo/countries";
import { mealEstimateInr } from "@/lib/food/cost-index";
import { GENERATION_STEPS } from "@/lib/constants";
import { formatDate, formatDateRange, formatDateTime } from "@/lib/dates";
import { planToText } from "@/lib/format";
import type { TripPlan } from "@/lib/schemas/plan";
import type { TripRequest } from "@/lib/schemas/tripRequest";
import { readSurpriseExcludes, writeSurpriseExcludes } from "@/lib/storage";
import { saveTrip, type SavedTrip } from "@/lib/trips";
import { cn, errorMessage } from "@/lib/utils";
import { CircuitOverview } from "@/components/plan/CircuitOverview";
import { DaySection } from "@/components/plan/DaySection";
import { BudgetSection } from "@/components/plan/BudgetSection";
import {
  FoodDetailsSection,
  HotelsSection,
  TransportDetailsSection,
  type SavedEnrichment,
} from "@/components/plan/EnrichmentSections";
import { SafetySection } from "@/components/plan/SafetySection";
import { Checklist } from "@/components/plan/Checklist";
import { WhatIfPanel } from "@/components/plan/WhatIfPanel";
import { GenerationOverlay } from "@/components/planner/GenerationOverlay";
import { PlanSection, SourceList } from "@/components/plan/PlanSection";
import { InfoList } from "@/components/plan/PlanSection";

const PlanMap = dynamic(() => import("@/components/plan/PlanMap"), {
  ssr: false,
  loading: () => (
    <div className="grid h-[380px] place-items-center rounded-2xl bg-white/40 text-xs text-muted ">
      Loading approximate map…
    </div>
  ),
});

const NAV_ITEMS = [
  { id: "summary", label: "Summary" },
  { id: "assumptions", label: "Assumptions" },
  { id: "itinerary", label: "Day by day" },
  { id: "whatif", label: "What-if" },
  { id: "transport", label: "Transport" },
  { id: "stay", label: "Stay" },
  { id: "food", label: "Food" },
  { id: "budget", label: "Budget" },
  { id: "safety", label: "Safety" },
  { id: "documents", label: "Checklist" },
  { id: "backup", label: "Backups" },
  { id: "map", label: "Map" },
  { id: "booking", label: "Booking help" },
  { id: "sources", label: "Sources" },
];

export function PlanView({
  trip,
  onPlanChange,
  onChecklistChange,
  onSave,
  saveStatus,
  saveError,
  savedLabel,
  isGuest,
}: {
  trip: SavedTrip;
  onPlanChange: (plan: TripPlan) => void;
  onChecklistChange: (checklist: Record<string, boolean>) => void;
  onSave: () => void;
  saveStatus: "idle" | "saving" | "saved" | "error";
  saveError: string;
  savedLabel: string;
  isGuest: boolean;
}) {
  const plan = trip.plan;
  const router = useRouter();
  const [changed, setChanged] = useState<string[]>([]);
  const [whatIfNotes, setWhatIfNotes] = useState("");
  const [actionLoading, setActionLoading] = useState<"regenerate" | "another" | "enhance" | null>(
    null,
  );
  const [actionError, setActionError] = useState("");
  const [quickLoading, setQuickLoading] = useState(false);
  const [quickError, setQuickError] = useState("");
  const [copyNotice, setCopyNotice] = useState("");
  const [enhanceNotice, setEnhanceNotice] = useState("");
  const actionController = useRef<AbortController | null>(null);
  const quickController = useRef<AbortController | null>(null);

  const allSources = [...plan.sources, ...plan.safety.sources].filter(
    (source, index, list) => list.findIndex((item) => item.url === source.url) === index,
  );
  const mapPins = plan.map.center !== null || plan.map.pins.length > 0;
  const navItems = NAV_ITEMS.filter((item) => item.id !== "map" || mapPins);

  function handleWhatIf(updatedPlan: TripPlan, updatedChanged: string[], notes: string) {
    // A what-if rewrites the itinerary, not the saved live data. Keep the
    // enrichment and recompute the budget from it without a model call.
    onPlanChange(
      withSavedEnrichmentBudget(
        { ...updatedPlan, enrichment: updatedPlan.enrichment ?? plan.enrichment },
        trip.request,
      ),
    );
    setChanged(updatedChanged);
    setWhatIfNotes(notes);
  }

  /** Recompute the deterministic budget from whichever enrichment the plan has. */
  function withSavedEnrichmentBudget(next: TripPlan, request: TripRequest): TripPlan {
    const enrichment = next.enrichment;
    if (!enrichment) return next;

    const hotels = (enrichment.hotels ?? []) as CleanHotel[];
    const transport = (enrichment.transport ?? []) as CleanTransport[];
    const foodDays = (enrichment.food?.days ?? []) as CleanFoodDay[];
    const requestForBudget = {
      ...request,
      budgetStyle: next.budget.style as TripRequest["budgetStyle"],
    };
    const targets = getTripTargets({ ...requestForBudget, days: next.facts.days });
    // Keep a choice the traveller made on the card; only compute one when the
    // plan has no saved recommendation yet.
    const saved = (enrichment.selection ?? null) as OptionSelection | null;
    const selection =
      saved && (saved.hotelIndex !== undefined || saved.outboundIndex !== undefined)
        ? saved
        : selectBudgetOptions({
            hotels,
            transport,
            request: requestForBudget,
            targets,
          });
    const hotel = selectedHotelPrice(hotels, selection);
    const fare = selectedTransportFare(transport, selection);
    const stats = foodPriceStats(foodDays);
    const foundMeal = stats.count >= 3 ? stats.medianInr : null;
    const country = resolveDestinationCountry({
      destination: next.destination.name,
      country: next.destination.country,
    });
    const estimate = mealEstimateInr(
      country.iso2,
      next.budget.style,
      next.budget.style === "Budget-friendly",
    );
    const computation = computeBudget({
      request: requestForBudget,
      targets,
      enrichment: {
        hotelNightFound: hotel.price,
        hotelNightSource: hotel.source,
        transportFound: fare.fare,
        transportSource: fare.source,
        mealFound: foundMeal,
        mealSource: foundMeal !== null ? "food price median" : null,
        mealEstimate: foundMeal === null ? estimate.amount : null,
        mealEstimateSource: foundMeal === null ? `cost index (${estimate.asOf})` : null,
        hotelsMissing: !hotels.length,
        transportMissing: !transport.length,
        foodMissing: !foodDays.length,
      },
    });

    return {
      ...next,
      enrichment: {
        ...enrichment,
        selection,
      },
      budget: {
        ...computationToBudget(
          computation,
          next.budget.style,
          Math.max(1, next.facts.travellers),
        ),
        cutCosts: next.budget.cutCosts,
      },
    };
  }

  async function quickWhatIf(change: string) {
    if (quickLoading) return;
    setQuickLoading(true);
    setQuickError("");
    const controller = new AbortController();
    quickController.current = controller;

    try {
      const response = await runWhatIf({ plan, change }, controller.signal);
      handleWhatIf(response.plan, response.changed, response.notes);
    } catch (caught) {
      if (controller.signal.aborted) setQuickError("Update cancelled.");
      else setQuickError(errorMessage(caught));
    } finally {
      setQuickLoading(false);
      quickController.current = null;
    }
  }

  function cancelAction() {
    actionController.current?.abort();
    setActionLoading(null);
  }

  async function regenerate() {
    if (actionLoading) return;
    setActionError("");
    setActionLoading("regenerate");
    const controller = new AbortController();
    actionController.current = controller;

    try {
      const response = await runPlan(
        trip.request,
        {
          name: plan.destination.name,
          region: plan.destination.region,
          country: plan.destination.country,
        },
        trip.request.budgetStyle,
        controller.signal,
        { placePool: plan.placePool ?? [] },
      );
      onPlanChange(
        withSavedEnrichmentBudget(
          {
            ...response.plan,
            id: plan.id,
            // Regenerating the text must not throw away the live data we paid
            // for. Keep it and recompute only the arithmetic.
            enrichment: plan.enrichment ?? response.plan.enrichment,
          },
          trip.request,
        ),
      );
      setChanged([]);
      setWhatIfNotes("Plan regenerated with a fresh set of estimates. Previous edits were replaced.");
    } catch (caught) {
      if (controller.signal.aborted) setActionError("Regeneration cancelled.");
      else setActionError(errorMessage(caught));
    } finally {
      setActionLoading(null);
      actionController.current = null;
    }
  }

  /**
   * Store the enrichment on the trip so reopening it costs no request. The
   * budget is also recomputed from the found values, with no model call.
   */
  function handleEnrichmentLoaded(value: SavedEnrichment) {
    // A manually loaded section is saved with the plan. The budget is recomputed
    // from the same recommended options the plan uses, with no model call.
    onPlanChange(
      withSavedEnrichmentBudget(
        { ...plan, enrichment: value as TripPlan["enrichment"] },
        trip.request,
      ),
    );
  }

  async function enhanceDescriptions() {
    if (actionLoading) return;
    setActionError("");
    setEnhanceNotice("");
    setActionLoading("enhance");
    const controller = new AbortController();
    actionController.current = controller;

    try {
      const response = await runEnhance(plan, trip.request, controller.signal);
      setEnhanceNotice(response.note);
      if (response.enhanced) onPlanChange(response.plan);
    } catch (caught) {
      if (controller.signal.aborted) setActionError("Enhancement cancelled.");
      else setActionError(errorMessage(caught));
    } finally {
      setActionLoading(null);
      actionController.current = null;
    }
  }

  async function showAnother() {
    if (actionLoading) return;
    setActionError("");
    setActionLoading("another");
    const controller = new AbortController();
    actionController.current = controller;

    try {
      const minimal = surpriseRequest(trip.request);
      const exclude = Array.from(
        new Set([...readSurpriseExcludes(), plan.destination.name]),
      ).slice(-10);
      const discovery = await runDiscover(minimal, {
        exclude,
        seed: Date.now(),
        signal: controller.signal,
      });
      const chosen = discovery.recommendations[0];
      if (!chosen) {
        throw new Error("We have run out of fresh ideas for those inputs. Edit your basics and try again.");
      }

      const response = await runPlan(
        minimal,
        {
          name: chosen.name,
          region: chosen.region,
          country: chosen.country,
          pitch: chosen.pitch,
        },
        minimal.budgetStyle,
        controller.signal,
      );

      writeSurpriseExcludes(
        Array.from(new Set([...exclude, chosen.name])).slice(-10),
      );
      await saveTrip({ plan: response.plan, request: minimal, mock: response.mock });
      router.push(`/plan/${response.plan.id}`);
    } catch (caught) {
      if (controller.signal.aborted) setActionError("Search cancelled.");
      else setActionError(errorMessage(caught));
    } finally {
      setActionLoading(null);
      actionController.current = null;
    }
  }

  async function copyPlan() {
    try {
      await navigator.clipboard.writeText(planToText(plan));
      setCopyNotice("Plan copied as text.");
    } catch {
      setCopyNotice("Could not copy automatically. Use Print instead.");
    }
  }

  const flightUrl = `https://www.google.com/travel/flights?q=${encodeURIComponent(`Flights to ${plan.destination.name}`)}`;
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(plan.destination.name)}`;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <GenerationOverlay
        open={actionLoading !== null}
        onCancel={cancelAction}
        steps={GENERATION_STEPS}
      />

      {isGuest ? (
        <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-warning/40 bg-warning-soft px-4 py-3 text-xs text-warning">
          <p>You&apos;re not signed in. Sign in to save this trip.</p>
          <Link
            href={`/login?next=${encodeURIComponent(`/plan/${trip.id}`)}`}
            className="font-semibold text-primary underline-offset-2 hover:underline"
          >
            Sign in
          </Link>
        </div>
      ) : null}

      {plan.degraded ? (
        <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-ink/30 bg-sun/50 px-4 py-3 text-xs text-ink">
          <p>
            Descriptions are simplified right now. The places, order and travel times are real.
          </p>
          <div className="flex items-center gap-2">
            {enhanceNotice ? <span className="text-muted">{enhanceNotice}</span> : null}
            <button
              type="button"
              onClick={enhanceDescriptions}
              disabled={actionLoading !== null}
              className="btn-secondary text-xs"
            >
              <Sparkles
                className={cn("h-3.5 w-3.5 text-accent", actionLoading === "enhance" && "animate-pulse")}
                aria-hidden="true"
              />
              Enhance descriptions
            </button>
          </div>
        </div>
      ) : null}

      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href="/trips" className="btn-secondary text-xs">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          My Trips
        </Link>
        <div className="flex flex-wrap items-center gap-1.5">
          <Link href="/planner" className="text-xs font-semibold text-muted hover:text-accent">
            Edit preferences
          </Link>
          <span className="text-muted/40">·</span>
          <Link href="#itinerary" className="text-xs font-semibold text-muted hover:text-accent">
            Edit activities
          </Link>
        </div>
      </div>

      <header
        id="summary"
        className="glass scroll-mt-28 p-5 motion-safe:animate-rise sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-accent">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                {plan.destination.region}
                {plan.destination.country && plan.destination.country !== plan.destination.region
                  ? `, ${plan.destination.country}`
                  : ""}
              </span>
              {trip.mock ? (
                <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[9px] font-bold normal-case tracking-normal text-ink  ">
                  Sample data · mock mode
                </span>
              ) : null}
            </div>
            <h1 className="display mt-2 break-words text-[clamp(2.2rem,5.5vw,4.5rem)] leading-[0.9] text-ink">
              {plan.destination.name}
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
              {plan.destination.summary}
            </p>
            <p className="mt-2 text-[11px] text-muted">
              Generated {formatDateTime(plan.createdAt)} · Saved to {savedLabel}
            </p>
          </div>

          <div className="no-print flex flex-wrap items-start gap-1.5">
            <button type="button" onClick={regenerate} disabled={actionLoading !== null} className="btn-secondary text-xs">
              <RefreshCw className={cn("h-3.5 w-3.5 text-accent", actionLoading === "regenerate" && "animate-spin")} aria-hidden="true" />
              Regenerate
            </button>
            <button
              type="button"
              onClick={() => {
                // Scroll to the live sections; each loads on demand and they
                // share one combined request.
                document.getElementById("stay")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="btn-secondary text-xs"
            >
              <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              Live details
            </button>
            <button type="button" onClick={onSave} className="btn-primary px-3 py-2.5 text-xs">
              <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
              {isGuest ? "Save to My Trips" : "Save"}
            </button>
            <details className="relative">
              <summary className="btn-secondary list-none text-xs [&::-webkit-details-marker]:hidden">
                <Share2 className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                Share
              </summary>
              <div
                data-lenis-prevent
                className="absolute right-0 z-30 mt-2 w-64 rounded-2xl border-2 border-ink bg-card p-2 shadow-[5px_5px_0_var(--ink)]"
              >
                <button
                  type="button"
                  onClick={copyPlan}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs text-ink transition hover:bg-accent-soft/60 "
                >
                  <Copy className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  Copy plan as text
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs text-ink transition hover:bg-accent-soft/60 "
                >
                  <Printer className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  Download as PDF (print)
                </button>
                <Link
                  href="#booking"
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs text-ink transition hover:bg-accent-soft/60 "
                >
                  <Ticket className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  Booking search links
                </Link>
              </div>
            </details>
            {trip.request.mode === "surprise" ? (
              <button
                type="button"
                onClick={showAnother}
                disabled={actionLoading !== null}
                className="btn-secondary text-xs"
              >
                <Shuffle className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                Not this one
              </button>
            ) : null}
          </div>
        </div>

        <p aria-live="polite" className="no-print mt-1 min-h-[14px] text-[10px] font-semibold text-ink">
          {saveStatus === "saving"
            ? "Saving…"
            : saveStatus === "saved"
              ? "Saved"
              : saveStatus === "error"
                ? "Not saved"
                : ""}
          {copyNotice ? ` ${copyNotice}` : ""}
        </p>
        {saveError ? (
          <p role="alert" className="status-danger mt-2 rounded-xl px-2.5 py-1.5 text-[10px] leading-relaxed">
            {saveError}
          </p>
        ) : null}

        <div className="mt-4 rounded-2xl border-2 border-ink bg-sun/30 p-3">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-ember">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            Why this trip
          </p>
          <p className="mt-1 text-xs leading-relaxed text-ink">{plan.destination.whyChosen}</p>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { icon: CalendarDays, label: "Dates", value: formatDateRange(plan.facts.startDate, plan.facts.endDate) },
            { icon: Clock, label: "Duration", value: `${plan.facts.days} day${plan.facts.days === 1 ? "" : "s"}` },
            { icon: Users, label: "Travellers", value: String(plan.facts.travellers) },
            { icon: MapPin, label: "Trip type", value: plan.facts.tripType },
          ].map(({ icon: Icon, label, value }) => (
            <div key={label} className="rounded-xl border border-ink/15 bg-paper p-2.5">
              <p className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wide text-muted">
                <Icon className="h-3 w-3" aria-hidden="true" />
                {label}
              </p>
              <p className="mt-0.5 text-xs font-bold text-ink">{value}</p>
            </div>
          ))}
        </div>
      </header>

      {plan.circuit ? (
        <div className="mt-3">
          <CircuitOverview plan={plan} />
        </div>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-2xl border border-border bg-accent-soft p-3 text-xs leading-relaxed text-ink   "
        >
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {actionError}
        </div>
      ) : null}

      {whatIfNotes ? (
        <div className="mt-3 flex items-start justify-between gap-3 rounded-2xl border-2 border-ink bg-sun/30 p-3">
          <div className="flex items-start gap-2">
            <Wand2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-accent">What-if applied</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-ink">{whatIfNotes}</p>
              {changed.length ? (
                <p className="mt-1 text-[10px] text-muted">
                  {changed.length} part{changed.length === 1 ? "" : "s"} changed. Look for the dark
                  highlights in the itinerary.
                </p>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setWhatIfNotes("");
              setChanged([]);
            }}
            aria-label="Dismiss what-if summary"
            className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-muted hover:bg-white/60 "
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <div
        data-lenis-prevent
        className="no-print mt-4 flex gap-1.5 overflow-x-auto pb-1 lg:hidden"
      >
        {navItems.map((item) => (
          <a
            key={item.id}
            href={`#${item.id}`}
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-full border-2 border-ink/20 bg-card px-3 py-1 text-[10px] font-semibold text-muted hover:border-ink hover:text-ember"
          >
            {item.label}
          </a>
        ))}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[210px_1fr]">
        <aside className="no-print hidden lg:block">
          <nav aria-label="Plan sections" className="sticky top-24">
            <div className="glass-soft p-3">
              <p className="px-2 text-[10px] font-bold uppercase tracking-wider text-muted">
                On this page
              </p>
              <ul className="mt-2 space-y-0.5">
                {navItems.map((item) => (
                  <li key={item.id}>
                    <a
                      href={`#${item.id}`}
                      className="block rounded-lg px-2 py-1.5 text-[11px] font-medium text-muted transition hover:bg-sun hover:text-ink"
                    >
                      {item.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </nav>
        </aside>

        <div className="min-w-0 space-y-4">
          <PlanSection
            id="assumptions"
            title="Assumptions"
            subtitle="What we guessed because some inputs were empty."
            icon={Info}
          >
            {plan.assumptions.length ? (
              <InfoList items={plan.assumptions} />
            ) : (
              <p className="text-xs text-muted">No extra assumptions were needed.</p>
            )}
          </PlanSection>

          <WhatIfPanel plan={plan} onUpdated={handleWhatIf} />

          <DaySection plan={plan} changed={changed} onPlanChange={onPlanChange} />
          <TransportDetailsSection
            plan={plan}
            request={trip.request}
            onPlanChange={onPlanChange}
            onEnrichmentLoaded={handleEnrichmentLoaded}
          />
          <HotelsSection
            plan={plan}
            request={trip.request}
            onPlanChange={onPlanChange}
            onEnrichmentLoaded={handleEnrichmentLoaded}
          />
          <FoodDetailsSection
            plan={plan}
            request={trip.request}
            onPlanChange={onPlanChange}
            onEnrichmentLoaded={handleEnrichmentLoaded}
          />
          <BudgetSection
            plan={plan}
            onPlanChange={onPlanChange}
            onQuickWhatIf={quickWhatIf}
            whatIfLoading={quickLoading}
            whatIfError={quickError}
          />
          <SafetySection plan={plan} />
          <Checklist
            plan={plan}
            checklist={trip.checklist}
            onChange={onChecklistChange}
            savedLabel={savedLabel}
          />

          <PlanSection
            id="backup"
            title="Backup plans"
            subtitle="Small plans for when the day does not go as planned."
            icon={CloudRain}
          >
            <div className="grid gap-2.5 sm:grid-cols-2">
              {plan.backupPlans.map((backup) => (
                <div key={backup.scenario} className="rounded-2xl bg-white/45 p-3 ">
                  <p className="text-xs font-bold text-ink">{backup.scenario}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted">{backup.plan}</p>
                </div>
              ))}
            </div>
          </PlanSection>

          {mapPins ? (
            <PlanSection
              id="map"
              title="Map"
              subtitle="Route and key stops. Pins are approximate — use local maps on the day."
              icon={MapIcon}
            >
              <PlanMap plan={plan} />
            </PlanSection>
          ) : null}

          <PlanSection
            id="booking"
            title="Booking help"
            subtitle="Search links only. WanderWise never books, pays or stores payment details."
            icon={Ticket}
          >
            <div className="grid gap-2 sm:grid-cols-3">
              {[
                { label: "Trains · IRCTC", href: "https://www.irctc.co.in/nget/train-search", note: "Official Indian Railways booking site" },
                { label: "Flights · Google", href: flightUrl, note: "Compare flight search results" },
                { label: "Maps · Google", href: mapsUrl, note: "Explore the destination" },
              ].map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="rounded-2xl border border-border bg-white/45 p-3 transition hover:border-accent/40 hover:bg-white/65   "
                >
                  <span className="flex items-center justify-between gap-2 text-xs font-bold text-ink">
                    {item.label}
                    <ExternalLink className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  </span>
                  <span className="mt-1 block text-[10px] leading-relaxed text-muted">{item.note}</span>
                </a>
              ))}
            </div>
            <p className="mt-3 rounded-xl bg-white/45 p-2.5 text-[10px] leading-relaxed text-muted ">
              Verify dates, prices and cancellation rules on the provider&apos;s site. Booking is
              always completed outside WanderWise.
            </p>
          </PlanSection>

          <PlanSection
            id="sources"
            title="Sources &amp; last checked"
            subtitle={`Plan generated ${formatDate(plan.createdAt.slice(0, 10))} · Safety info checked ${formatDate(plan.safety.lastUpdated)}`}
            icon={BookOpen}
          >
            <SourceList sources={allSources} />
            <p className="mt-3 text-[10px] leading-relaxed text-muted">
              Tavily research sources appear when live search is used. Always open the original
              source before relying on a price, opening time or advisory. No source here guarantees
              availability, safety or allergy-free food.
            </p>
          </PlanSection>

          <div className="no-print flex flex-wrap items-center justify-between gap-3 pb-6 pt-1 text-[11px] text-muted">
            <p className="flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 text-ink " aria-hidden="true" />
              Every change is saved to {savedLabel} automatically.
            </p>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="font-semibold text-ember hover:underline"
            >
              Back to top
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
