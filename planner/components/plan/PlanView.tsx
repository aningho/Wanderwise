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
  CircleDollarSign,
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
import { formatINR } from "@/lib/budget";
import { GENERATION_STEPS } from "@/lib/constants";
import { formatDate, formatDateRange, formatDateTime } from "@/lib/dates";
import { planToText } from "@/lib/format";
import type { TripPlan } from "@/lib/schemas/plan";
import {
  applyFoodChoice,
  applyHotelChoice,
  applyTransportChoice,
} from "@/lib/enrichmentBudget";
import {
  autoFixBudget,
  calculateBudget,
  type BudgetCandidate,
} from "@/lib/budgetEngine";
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
import type { TripIdea } from "@/lib/schemas/multiCity";
import { usePlannerStore } from "@/store/planner";
import { DaySection } from "@/components/plan/DaySection";
import { IdeasSection } from "@/components/plan/IdeasSection";
import { QuickFactsCard } from "@/components/plan/QuickFactsCard";
import { ItineraryChecks } from "@/components/plan/ItineraryChecks";
import { validateItinerary } from "@/lib/itineraryValidation";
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
  const requestedStops = requested.map((stop, index) => {
    const isLast = index === requested.length - 1;
    const fallback = isLast ? Math.max(1, nightsLeft - evenShare * (requested.length - 1)) : evenShare;
    return { ...stop, nights: stop.nights ?? fallback };
  });
  const stops = plan.stops?.length
    ? plan.stops.map((stop) => ({
        city: stop.city,
        country: stop.country ?? "",
        nights: stop.nights,
      }))
    : requestedStops;
  const totalNights = stops.reduce((sum, stop) => sum + stop.nights, 0);
  const legs = plan.legs ?? [];

  return (
    <PlanSection
      id="route"
      title="Route overview"
      subtitle="Stops in order, with the nights planned at each place."
      icon={Route}
      className="mt-4"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
        {stops.map((stop, index) => {
          const leg = legs.find(
            (item) =>
              item.from.toLowerCase() === stop.city.toLowerCase() &&
              (index < stops.length - 1
                ? item.to.toLowerCase() === stops[index + 1].city.toLowerCase()
                : true),
          );
          return (
            <div key={`${stop.city}-${index}`} className="flex min-w-0 flex-1 items-center gap-2">
              <div className="min-w-0 flex-1 rounded-2xl border border-border bg-white/45 p-3">
                <p className="text-[9px] font-bold uppercase tracking-wide text-muted">Stop {index + 1}</p>
                <p className="mt-0.5 truncate text-sm font-bold text-ink">{stop.city}</p>
                <p className="text-[10px] text-muted">
                  {stop.country || "Country not set"} · {stop.nights} night{stop.nights === 1 ? "" : "s"}
                </p>
                {leg ? (
                  <p className="mt-1 text-[9px] leading-relaxed text-muted">
                    → {leg.mode} · {leg.duration}
                    {leg.cost.amount > 0 ? ` · ${formatINR(leg.cost.amount)}` : ""}
                  </p>
                ) : null}
              </div>
              {index < stops.length - 1 ? (
                <div className="flex shrink-0 flex-col items-center px-0.5 text-muted">
                  <span className="text-[9px] font-semibold">→</span>
                  <span className="text-[8px]">leg</span>
                </div>
              ) : null}
            </div>
          );
        })}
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
  { id: "currency", label: "Currencies" },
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
  { id: "ideas", label: "Other ideas" },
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
  const setRequest = usePlannerStore((state) => state.setRequest);
  const setTab = usePlannerStore((state) => state.setTab);
  const { user, loading: authLoading } = useAuth();
  const [changed, setChanged] = useState<string[]>([]);
  const [whatIfNotes, setWhatIfNotes] = useState("");
  const [actionLoading, setActionLoading] = useState<"regenerate" | "another" | null>(null);
  const [actionError, setActionError] = useState("");
  const [quickLoading, setQuickLoading] = useState(false);
  const [quickError, setQuickError] = useState("");
  const [copyNotice, setCopyNotice] = useState("");
  const [strictFixNote, setStrictFixNote] = useState("");
  const [strictWhatIfWarning, setStrictWhatIfWarning] = useState("");
  const [detailsVisible, setDetailsVisible] = useState(false);
  const detailsRef = useRef<HTMLDivElement>(null);
  const [selectedHotelName, setSelectedHotelName] = useState<string | null>(null);
  const [selectedTransportId, setSelectedTransportId] = useState<string | null>(null);
  const [foodApplied, setFoodApplied] = useState(false);
  const actionController = useRef<AbortController | null>(null);
  const quickController = useRef<AbortController | null>(null);
  const appliedHotelRef = useRef(false);
  const strictFixRef = useRef<string | null>(null);
  const enrichments = useEnrichments(
    plan,
    trip.request,
    detailsVisible || Boolean(trip.request.strictBudget),
  );

  useEffect(() => {
    const node = detailsRef.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      const timer = window.setTimeout(() => setDetailsVisible(true), 0);
      return () => window.clearTimeout(timer);
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setDetailsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "400px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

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

  // Strict-budget auto-fix: use only choices already returned by the live
  // providers. The order is food → hotel → transport so the cheapest wins first.
  useEffect(() => {
    if (!trip.request.strictBudget || strictFixRef.current === plan.id) return;
    const summary = calculateBudget(plan, { strict: true });
    if (summary.status !== "over" || !summary.cap) return;

    const candidates: BudgetCandidate[] = [];
    const travellers = Math.max(1, plan.facts.travellers);

    const food = enrichments.food.data;
    if (food?.days.length) {
      const foodPerPerson = food.days.reduce((sum, day) => {
        const prices = [
          day.breakfast?.typicalPrice,
          day.lunch?.typicalPrice,
          day.dinner?.typicalPrice,
          day.snacks?.typicalPrice,
        ].filter((price): price is number => typeof price === "number" && price > 0);
        return sum + (prices.length ? Math.min(...prices) : 0);
      }, 0);
      if (foodPerPerson > 0) {
        candidates.push({
          label: "cheaper food",
          plan: applyFoodChoice(plan, foodPerPerson * travellers),
        });
      }
    }

    const hotels = (enrichments.hotels.data?.hotels ?? [])
      .filter((hotel) => hotel.priceStatus !== "na" && hotel.pricePerNight !== null)
      .sort((a, b) => (a.pricePerNight ?? 0) - (b.pricePerNight ?? 0));
    for (const hotel of hotels.slice(0, 2)) {
      candidates.push({ label: `hotel ${hotel.name}`, plan: applyHotelChoice(plan, hotel) });
    }

    const transport = enrichments.transport.data;
    if (transport) {
      const options: Array<{
        label: string;
        fare: number;
        priceStatus: "found" | "estimate" | "na";
        direction: "outbound" | "return";
      }> = [];
      for (const train of transport.trains) {
        const fare = train.fares
          .map((item) => item.price)
          .filter((price): price is number => price !== null)
          .sort((a, b) => a - b)[0];
        if (fare !== undefined) {
          options.push({ label: train.name, fare, priceStatus: train.priceStatus, direction: train.direction });
        }
      }
      for (const bus of transport.buses) {
        if (bus.fare !== null) {
          options.push({ label: bus.operator, fare: bus.fare, priceStatus: bus.priceStatus, direction: bus.direction });
        }
      }
      for (const flight of transport.flights) {
        if (flight.fare !== null) {
          options.push({ label: flight.airline, fare: flight.fare, priceStatus: flight.priceStatus, direction: flight.direction });
        }
      }
      options
        .sort((a, b) => a.fare - b.fare)
        .slice(0, 3)
        .forEach((option) => {
          candidates.push({
            label: option.label,
            plan: applyTransportChoice(plan, option),
          });
        });
    }

    if (!candidates.length) return;
    const fixed = autoFixBudget(plan, candidates, { strict: true, maxRounds: 3 });
    if (fixed.summary.totalGroup >= summary.totalGroup) return;

    const timer = window.setTimeout(() => {
      strictFixRef.current = plan.id;
      setStrictFixNote(
        fixed.fitted
          ? `Strict budget: switched to cheaper live options (${fixed.rounds} change${fixed.rounds === 1 ? "" : "s"}).`
          : `Strict budget: we found ${formatINR(fixed.summary.totalGroup)} as the cheapest available choice, but it is still over.`,
      );
      onPlanChange(fixed.plan);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [plan, enrichments.food.data, enrichments.hotels.data, enrichments.transport.data, onPlanChange, trip.request.strictBudget]);

  const allSources = [...plan.sources, ...plan.safety.sources].filter(
    (source, index, list) => list.findIndex((item) => item.url === source.url) === index,
  );
  const weatherByDate = Object.fromEntries(
    (enrichments.weather.data?.days ?? []).map((day) => [day.date, day]),
  );
  const itineraryWarnings = validateItinerary(plan, {
    pace: trip.request.pace,
    weatherByDate,
  });

  function handleWhatIf(updatedPlan: TripPlan, updatedChanged: string[], notes: string) {
    const strictSummary = calculateBudget(updatedPlan, { strict: true });
    if (trip.request.strictBudget && strictSummary.status === "over") {
      setStrictWhatIfWarning(
        `This change would put the trip over the strict budget by ${formatINR(strictSummary.overBy)}. Try a cheaper option, remove a day/stop, or raise the budget.`,
      );
    } else {
      setStrictWhatIfWarning("");
    }
    onPlanChange(updatedPlan);
    setChanged(updatedChanged);
    setWhatIfNotes(notes);
  }

  function raiseStrictBudget() {
    const summary = calculateBudget(plan, { strict: true });
    const used =
      summary.targetMode === "per_person" ? summary.totalPerPerson : summary.totalGroup;
    const target = Math.max(1, Math.ceil(used));
    onPlanChange({
      ...plan,
      budget: {
        ...plan.budget,
        target,
        targetMode: summary.targetMode ?? "total",
        status: "within",
        overBy: null,
      },
    });
    setStrictFixNote(`Strict budget cap raised to ${formatINR(target)}.`);
  }

  function planIdea(idea: TripIdea) {
    setRequest({
      ...trip.request,
      mode: "plan",
      travelType: "Multi-City",
      to: undefined,
      stops: idea.stops.map((stop) => ({
        city: stop.city,
        country: stop.country ?? undefined,
        nights: stop.nights,
      })),
    });
    setTab("plan");
    router.push("/planner");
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

        <QuickFactsCard
          destination={plan.destination.name}
          location={[plan.destination.region, plan.destination.country]
            .filter(Boolean)
            .join(", ")}
        />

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

      {plan.exchangeRates?.length ? (
        <PlanSection
          id="currency"
          title="Currencies & exchange rates"
          subtitle="Rates are fetched from Frankfurter and shown with the date received."
          icon={CircleDollarSign}
          className="mt-4"
        >
          <div className="grid gap-2 sm:grid-cols-3">
            {plan.exchangeRates.map((rate) => (
              <div key={rate.currency} className="rounded-2xl bg-white/45 p-3">
                <p className="text-[9px] font-bold uppercase tracking-wide text-muted">
                  {rate.country}
                </p>
                <p className="mt-0.5 text-sm font-bold text-ink">{rate.currency}</p>
                <p className="text-[11px] text-muted">
                  1 {rate.currency} = {formatINR(rate.rateToInr)}
                </p>
                <p className="mt-0.5 text-[9px] text-muted">
                  Rate date {rate.date} · {rate.source}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[10px] text-muted">
            Exchange rates change daily. Confirm with your bank or card provider before paying.
          </p>
        </PlanSection>
      ) : null}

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

          <WhatIfPanel
            plan={plan}
            onUpdated={handleWhatIf}
            weatherByDate={weatherByDate}
          />

          <DaySection
            plan={plan}
            changed={changed}
            onPlanChange={onPlanChange}
            hotelName={chosenHotel?.name ?? null}
            foodByDay={foodByDay}
            weatherByDate={weatherByDate}
            weatherNote={enrichments.weather.data?.note ?? null}
          />
          <ItineraryChecks warnings={itineraryWarnings} />
          <TransportSection plan={plan} />
          <div ref={detailsRef} className="space-y-4">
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
          </div>
          {strictWhatIfWarning ? (
            <div className="rounded-2xl border border-amber-300/70 bg-amber-50/80 p-3 text-[11px] leading-relaxed text-amber-900">
              {strictWhatIfWarning}
            </div>
          ) : null}
          {strictFixNote ? (
            <div className="rounded-2xl border border-emerald-300/60 bg-emerald-50/70 p-3 text-[11px] leading-relaxed text-emerald-900">
              {strictFixNote}
            </div>
          ) : null}
          <BudgetSection
            plan={plan}
            onPlanChange={onPlanChange}
            onQuickWhatIf={quickWhatIf}
            whatIfLoading={quickLoading}
            whatIfError={quickError}
            strictBudget={Boolean(trip.request.strictBudget)}
            onRaiseBudget={raiseStrictBudget}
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

          <IdeasSection plan={plan} request={trip.request} onPlanIdea={planIdea} />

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
