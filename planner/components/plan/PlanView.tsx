"use client";

import { useEffect, useRef, useState } from "react";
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
  Route,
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

import { runDiscover, runPlan, runWhatIf, surpriseRequest } from "@/lib/client/api";
import { GENERATION_STEPS } from "@/lib/constants";
import { formatDate, formatDateRange, formatDateTime } from "@/lib/dates";
import { planToText } from "@/lib/format";
import type { TripPlan } from "@/lib/schemas/plan";
import {
  applyFoodChoice,
  applyHotelChoice,
  applyTransportChoice,
} from "@/lib/enrichmentBudget";
import { readSurpriseExcludes, writeSurpriseExcludes } from "@/lib/storage";
import { saveTrip, type SavedTrip } from "@/lib/trips";
import { cn, errorMessage } from "@/lib/utils";
import { useAuth } from "@/components/auth/AuthProvider";
import {
  HotelDetailsSection,
  LiveFoodSection,
  LiveTransportSection,
  type TransportOption,
} from "@/components/plan/EnrichmentSections";
import { useEnrichments } from "@/components/plan/useEnrichments";
import type { Hotel } from "@/lib/schemas/enrichment";
import { DaySection } from "@/components/plan/DaySection";
import { BudgetSection } from "@/components/plan/BudgetSection";
import {
  AccommodationSection,
  FoodSection,
  TransportSection,
} from "@/components/plan/LogisticsSections";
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

function MultiCityRoute({ trip, plan }: { trip: SavedTrip; plan: TripPlan }) {
  const requested = trip.request.stops ?? [];
  if (requested.length < 2) return null;

  const nightsLeft = Math.max(0, plan.facts.days);
  const evenShare = Math.max(1, Math.floor(nightsLeft / requested.length));
  const stops = requested.map((stop, index) => {
    const isLast = index === requested.length - 1;
    const fallback = isLast ? Math.max(1, nightsLeft - evenShare * (requested.length - 1)) : evenShare;
    return { ...stop, nights: stop.nights ?? fallback };
  });
  const totalNights = stops.reduce((sum, stop) => sum + stop.nights, 0);

  return (
    <PlanSection
      id="route"
      title="Route overview"
      subtitle="Stops in order, with the nights planned at each place."
      icon={Route}
      className="mt-4"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
        {stops.map((stop, index) => (
          <div key={`${stop.city}-${index}`} className="flex min-w-0 flex-1 items-center gap-2">
            <div className="min-w-0 flex-1 rounded-2xl border border-border bg-white/45 p-3">
              <p className="text-[9px] font-bold uppercase tracking-wide text-muted">Stop {index + 1}</p>
              <p className="mt-0.5 truncate text-sm font-bold text-ink">{stop.city}</p>
              <p className="text-[10px] text-muted">
                {stop.country || "Country not set"} · {stop.nights} night{stop.nights === 1 ? "" : "s"}
              </p>
            </div>
            {index < stops.length - 1 ? (
              <div className="flex shrink-0 flex-col items-center px-0.5 text-muted">
                <span className="text-[9px] font-semibold">→</span>
                <span className="text-[8px]">leg</span>
              </div>
            ) : null}
          </div>
        ))}
      </div>
      <p className="mt-2 text-[10px] leading-relaxed text-muted">
        {totalNights > plan.facts.days
          ? `Nights add up to ${totalNights}, more than the ${plan.facts.days} days available. We'll keep the plan light.`
          : "Intercity fares, times and sources are in the transport section."}
      </p>
    </PlanSection>
  );
}

const NAV_ITEMS = [
  { id: "summary", label: "Summary" },
  { id: "route", label: "Route" },
  { id: "assumptions", label: "Assumptions" },
  { id: "itinerary", label: "Day by day" },
  { id: "whatif", label: "What-if" },
  { id: "transport", label: "Transport" },
  { id: "transport-live", label: "Live transport" },
  { id: "stay", label: "Stay" },
  { id: "hotels", label: "Live hotels" },
  { id: "food", label: "Food" },
  { id: "food-live", label: "Live food" },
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
}: {
  trip: SavedTrip;
  onPlanChange: (plan: TripPlan) => void;
  onChecklistChange: (checklist: Record<string, boolean>) => void;
  onSave: () => void;
  saveStatus: "idle" | "saving" | "saved" | "error";
  saveError: string;
  savedLabel: string;
}) {
  const plan = trip.plan;
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [changed, setChanged] = useState<string[]>([]);
  const [whatIfNotes, setWhatIfNotes] = useState("");
  const [actionLoading, setActionLoading] = useState<"regenerate" | "another" | null>(null);
  const [actionError, setActionError] = useState("");
  const [quickLoading, setQuickLoading] = useState(false);
  const [quickError, setQuickError] = useState("");
  const [copyNotice, setCopyNotice] = useState("");
  const [selectedHotelName, setSelectedHotelName] = useState<string | null>(null);
  const [selectedTransportId, setSelectedTransportId] = useState<string | null>(null);
  const [foodApplied, setFoodApplied] = useState(false);
  const actionController = useRef<AbortController | null>(null);
  const quickController = useRef<AbortController | null>(null);
  const appliedHotelRef = useRef(false);
  const enrichments = useEnrichments(plan, trip.request);

  const hotelOptions = enrichments.hotels.data?.hotels ?? [];
  const preferredHotel = hotelOptions[1];
  const defaultHotel =
    preferredHotel &&
    preferredHotel.priceStatus !== "na" &&
    preferredHotel.pricePerNight !== null
      ? preferredHotel
      : hotelOptions.find(
            (hotel) => hotel.priceStatus !== "na" && hotel.pricePerNight !== null,
          ) ??
        hotelOptions[0] ??
        null;
  const chosenHotel =
    hotelOptions.find((hotel) => hotel.name === selectedHotelName) ?? defaultHotel;

  const foodByDay: Record<number, string[]> = {};
  for (const foodDay of enrichments.food.data?.days ?? []) {
    const names = [foodDay.breakfast, foodDay.lunch, foodDay.dinner, foodDay.snacks]
      .filter((place): place is NonNullable<typeof place> => Boolean(place))
      .map((place) => place.name);
    if (names.length) foodByDay[foodDay.day] = names;
  }

  // Apply the best-value hotel once, then let explicit choices take over.
  // The timer keeps this out of the synchronous effect body (React lint).
  useEffect(() => {
    if (appliedHotelRef.current || selectedHotelName || !chosenHotel) return;
    if (chosenHotel.priceStatus === "na" || chosenHotel.pricePerNight === null) return;
    const timer = window.setTimeout(() => {
      if (appliedHotelRef.current) return;
      appliedHotelRef.current = true;
      setSelectedHotelName(chosenHotel.name);
      onPlanChange(applyHotelChoice(plan, chosenHotel));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [chosenHotel, selectedHotelName, plan, onPlanChange]);

  function chooseHotel(hotel: Hotel) {
    appliedHotelRef.current = true;
    setSelectedHotelName(hotel.name);
    onPlanChange(applyHotelChoice(plan, hotel));
  }

  function chooseTransport(option: TransportOption) {
    setSelectedTransportId(option.id);
    if (option.fare === null) return;
    onPlanChange(
      applyTransportChoice(plan, {
        label: option.name,
        fare: option.fare,
        priceStatus: option.priceStatus,
        direction: option.direction,
      }),
    );
  }

  function useFoodEstimate(estimate: number) {
    onPlanChange(applyFoodChoice(plan, estimate));
    setFoodApplied(true);
  }

  const allSources = [...plan.sources, ...plan.safety.sources].filter(
    (source, index, list) => list.findIndex((item) => item.url === source.url) === index,
  );

  function handleWhatIf(updatedPlan: TripPlan, updatedChanged: string[], notes: string) {
    onPlanChange(updatedPlan);
    setChanged(updatedChanged);
    setWhatIfNotes(notes);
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
      );
      onPlanChange({ ...response.plan, id: plan.id });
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

      {!authLoading && !user ? (
        <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300/60 bg-amber-50/80 p-3 text-[11px] leading-relaxed text-amber-900">
          <span className="flex items-start gap-2">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            You&apos;re not signed in. Sign in to save this trip.
          </span>
          <button
            type="button"
            onClick={onSave}
            className="font-bold underline underline-offset-2"
          >
            Sign in
          </button>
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

      <header id="summary" className="glass scroll-mt-28 p-5 sm:p-6">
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
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[9px] font-bold normal-case tracking-normal text-amber-800">
                  Sample data · mock mode
                </span>
              ) : null}
            </div>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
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
            <button type="button" onClick={onSave} className="btn-primary px-3 py-2.5 text-xs">
              <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
              Save
            </button>
            <details className="relative">
              <summary className="btn-secondary list-none text-xs [&::-webkit-details-marker]:hidden">
                <Share2 className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                Share
              </summary>
              <div className="absolute right-0 z-30 mt-2 w-64 rounded-2xl border border-border bg-[rgb(var(--surface))] p-2 shadow-2xl ">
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

        <p
          aria-live="polite"
          className={cn(
            "no-print mt-1 min-h-[14px] text-[10px] font-semibold",
            saveStatus === "error" ? "text-rose-700" : "text-emerald-700",
          )}
        >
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

        <div className="mt-4 rounded-2xl border border-accent/20 bg-accent-soft/50 p-3 ">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-accent">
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
            <div key={label} className="rounded-xl bg-white/45 p-2.5 ">
              <p className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wide text-muted">
                <Icon className="h-3 w-3" aria-hidden="true" />
                {label}
              </p>
              <p className="mt-0.5 text-xs font-bold text-ink">{value}</p>
            </div>
          ))}
        </div>
      </header>

      <MultiCityRoute trip={trip} plan={plan} />

      {actionError ? (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-2xl border border-rose-300/60 bg-rose-50/80 p-3 text-xs leading-relaxed text-rose-800"
        >
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {actionError}
        </div>
      ) : null}

      {whatIfNotes ? (
        <div className="mt-3 flex items-start justify-between gap-3 rounded-2xl border border-accent/20 bg-accent-soft/50 p-3 ">
          <div className="flex items-start gap-2">
            <Wand2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-accent">What-if applied</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-ink">{whatIfNotes}</p>
              {changed.length ? (
                <p className="mt-1 text-[10px] text-muted">
                  {changed.length} part{changed.length === 1 ? "" : "s"} changed. Look for the violet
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

      <div className="no-print mt-4 flex gap-1.5 overflow-x-auto pb-1 lg:hidden">
        {NAV_ITEMS.map((item) => (
          <a
            key={item.id}
            href={`#${item.id}`}
            className="shrink-0 rounded-full border border-border bg-white/45 px-2.5 py-1 text-[10px] font-semibold text-muted hover:text-accent  "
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
                {NAV_ITEMS.map((item) => (
                  <li key={item.id}>
                    <a
                      href={`#${item.id}`}
                      className="block rounded-lg px-2 py-1.5 text-[11px] font-medium text-muted transition hover:bg-white/55 hover:text-accent "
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

          <DaySection
            plan={plan}
            changed={changed}
            onPlanChange={onPlanChange}
            hotelName={chosenHotel?.name ?? null}
            foodByDay={foodByDay}
            weatherByDate={Object.fromEntries(
              (enrichments.weather.data?.days ?? []).map((day) => [day.date, day]),
            )}
            weatherNote={enrichments.weather.data?.note ?? null}
          />
          <TransportSection plan={plan} />
          <LiveTransportSection
            state={enrichments.transport}
            request={trip.request}
            plan={plan}
            selectedId={selectedTransportId}
            onChoose={chooseTransport}
          />
          <AccommodationSection plan={plan} />
          <HotelDetailsSection
            state={enrichments.hotels}
            plan={plan}
            selectedName={selectedHotelName}
            onChoose={chooseHotel}
          />
          <FoodSection plan={plan} />
          <LiveFoodSection
            state={enrichments.food}
            plan={plan}
            request={trip.request}
            onUseFood={useFoodEstimate}
            foodApplied={foodApplied}
          />
          <BudgetSection
            plan={plan}
            onPlanChange={onPlanChange}
            onQuickWhatIf={quickWhatIf}
            whatIfLoading={quickLoading}
            whatIfError={quickError}
            strictBudget={Boolean(trip.request.strictBudget)}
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

          <PlanSection
            id="map"
            title="Map"
            subtitle="Route and key stops. Pins are approximate — use local maps on the day."
            icon={MapIcon}
          >
            <PlanMap plan={plan} />
          </PlanSection>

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
              <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              Every change is saved to {savedLabel} automatically.
            </p>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="font-semibold text-accent hover:underline"
            >
              Back to top
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
