"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  ChevronDown,
  Compass,
  Gift,
  MapPin,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
} from "lucide-react";

import {
  GENERATION_STEPS,
  MAX_INTERESTS,
  PLANNER_TABS,
  type PlannerTab,
} from "@/lib/constants";
import { discoverAndStore, surpriseFlow } from "@/lib/client/flows";
import { usePlanStream } from "@/lib/client/use-plan-stream";
import type { PlanStreamBody } from "@/lib/client/plan-stream";
import { saveTrip } from "@/lib/trips";
import { passportExpiryWarning } from "@/lib/dates";
import { applyPresetToForm } from "@/lib/presets/apply";
import { parsePresetSearchParams } from "@/lib/presets/url";
import { hasUserInput } from "@/lib/tripInput";
import { cn, errorMessage, stripEmpty } from "@/lib/utils";
import type { TripRequest } from "@/lib/schemas/tripRequest";
import { usePlannerStore } from "@/store/planner";
import { Button } from "@/components/wander";
import { GenerationOverlay } from "@/components/planner/GenerationOverlay";
import { LivePlan } from "@/components/plan/LivePlan";
import { TripBasicsCard } from "@/components/planner/TripBasicsCard";
import { PeopleBudgetCard } from "@/components/planner/PeopleBudgetCard";
import { InterestsCard } from "@/components/planner/InterestsCard";
import { HealthSafetyCard } from "@/components/planner/HealthSafetyCard";
import { DocumentsCard } from "@/components/planner/DocumentsCard";
import { ExtraOptionsCard, UniqueTripBox } from "@/components/planner/ExtraOptionsCard";
import { RangeControl } from "@/components/ui/FormControls";

const tabIcons = {
  plan: MapPin,
  discover: Compass,
  surprise: Gift,
} as const;

const UNUSUALNESS_OPTIONS = ["Popular", "Offbeat", "Hidden gem"] as const;

function unusualnessLabel(value: number | undefined): string {
  const number = value ?? 50;
  if (number < 34) return "Popular";
  if (number <= 66) return "Offbeat";
  return "Hidden gem";
}

export function PlannerForm() {
  const router = useRouter();
  const request = usePlannerStore((state) => state.request);
  const activeTab = usePlannerStore((state) => state.activeTab);
  const advanced = usePlannerStore((state) => state.advanced);
  const presetName = usePlannerStore((state) => state.presetName);
  const setField = usePlannerStore((state) => state.setField);
  const applyPreset = usePlannerStore((state) => state.applyPreset);
  const dismissPreset = usePlannerStore((state) => state.dismissPreset);
  const setTab = usePlannerStore((state) => state.setTab);
  const setAdvanced = usePlannerStore((state) => state.setAdvanced);
  const hydrateAdvanced = usePlannerStore((state) => state.hydrateAdvanced);
  const reset = usePlannerStore((state) => state.reset);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [liveRequest, setLiveRequest] = useState<TripRequest | null>(null);
  const reduced = useReducedMotion();
  const controllerRef = useRef<AbortController | null>(null);
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const liveBodyRef = useRef<PlanStreamBody | null>(null);

  const planStream = usePlanStream({
    onDone: async (plan) => {
      const body = liveBodyRef.current;
      if (!body) return;
      await saveTrip({ plan, request: body.request, mock: false });
      router.replace(`/plan/${plan.id}`);
    },
  });

  useEffect(() => {
    hydrateAdvanced();
  }, [hydrateAdvanced]);

  useEffect(() => {
    const parsed = parsePresetSearchParams(window.location.search);
    if (!parsed.pkg || !parsed.config) return;
    applyPreset(parsed.pkg.name, applyPresetToForm(parsed.pkg, parsed.config));
  }, [applyPreset]);

  useEffect(() => {
    if (planStream.state.status !== "streaming") return;
    // The form is long; bring the live plan shell into view as soon as it
    // appears so the first skeleton is visible without a manual scroll.
    document.getElementById("live-plan")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }, [planStream.state.status]);

  const inputPresent = hasUserInput(request);
  const warnings: string[] = [];

  if (
    request.startDate &&
    request.endDate &&
    request.endDate < request.startDate
  ) {
    warnings.push("Your end date is before the start date. Please check it before generating.");
  }

  const expiryWarning = passportExpiryWarning(
    request.documents?.passportValidTill,
    request.startDate,
  );
  if (expiryWarning) warnings.push(expiryWarning);

  if ((request.interests?.length ?? 0) > MAX_INTERESTS) {
    warnings.push(`Please keep interests to ${MAX_INTERESTS} or fewer so the plan stays focused.`);
  }

  function closeAdvancedMenu() {
    detailsRef.current?.removeAttribute("open");
  }

  function handleTab(tab: PlannerTab) {
    setTab(tab);
    setError("");
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    if (!inputPresent) {
      setError("Add at least one detail — any single field or chip is enough to start.");
      return;
    }

    setError("");
    const controller = new AbortController();
    controllerRef.current = controller;
    setLoading(true);

    try {
      const clean = stripEmpty({
        ...request,
        mode: activeTab,
      }) as TripRequest;

      if (activeTab === "discover") {
        await discoverAndStore(clean, { signal: controller.signal });
        router.push("/discover");
        return;
      }

      if (activeTab === "surprise") {
        const result = await surpriseFlow(clean, {
          seed: Date.now(),
          signal: controller.signal,
        });
        router.push(`/plan/${result.id}`);
        return;
      }

      if (clean.to) {
        const body: PlanStreamBody = {
          request: clean,
          destination: { name: clean.to },
          budgetStyle: clean.budgetStyle,
        };
        liveBodyRef.current = body;
        setLiveRequest(clean);
        await planStream.start(body);
        return;
      }

      await discoverAndStore(clean, { signal: controller.signal });
      router.push("/discover");
    } catch (caught) {
      if (controller.signal.aborted) {
        setError("Generation cancelled. Your inputs are still here.");
      } else {
        setError(errorMessage(caught));
      }
    } finally {
      setLoading(false);
      controllerRef.current = null;
    }
  }

  function cancelGeneration() {
    controllerRef.current?.abort();
    planStream.cancel();
    setLoading(false);
  }

  const discoverySteps = [GENERATION_STEPS[0], GENERATION_STEPS[1], GENERATION_STEPS[2], "Comparing fit"];
  const planSteps = [
    GENERATION_STEPS[0],
    GENERATION_STEPS[2],
    GENERATION_STEPS[3],
    GENERATION_STEPS[4],
  ];
  const overlaySteps =
    activeTab === "discover" ? discoverySteps : activeTab === "plan" ? planSteps : GENERATION_STEPS;

  const buttonLabel =
    activeTab === "discover"
      ? "Discover 3 Places"
      : activeTab === "surprise"
        ? "Surprise Me"
        : "Generate My Travel Plan";

  const sections = advanced
    ? [
        { id: "trip-basics", label: "Trip Basics" },
        { id: "people-budget", label: "People & Budget" },
        { id: "interests", label: "Interests & Preferences" },
        { id: "health-safety", label: "Health & Safety" },
        { id: "documents", label: "Travel Documents" },
        { id: "extra-options", label: "Extra Options" },
      ]
    : [
        { id: "trip-basics", label: "Trip Basics" },
        { id: "people-budget", label: "People & Budget" },
        { id: "unique-trip", label: "Your unique trip" },
      ];

  return (
    <>
      <div className="xl:grid xl:grid-cols-[180px_minmax(0,1fr)] xl:gap-5">
        <aside className="hidden xl:block">
          <nav
            aria-label="Planner sections"
            className="sticky top-24 rounded-2xl border-2 border-ink bg-card p-3 shadow-[4px_4px_0_var(--ink)]"
          >
            <p className="px-2 text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
              On this form
            </p>
            <ul className="mt-2 space-y-0.5">
              {sections.map((section) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className="flex min-h-[36px] items-center rounded-lg px-2 py-1.5 text-[11px] font-medium text-muted transition hover:bg-sun hover:text-ink"
                  >
                    {section.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        <form
          id="planner-form"
          onSubmit={handleSubmit}
          aria-label="WanderWise planner"
          className="glass relative min-w-0 p-3 pb-24 sm:p-5 lg:p-6 lg:pb-6"
        >
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {/*
            Mobile wraps the tabs onto their own line rather than scrolling them
            under the Advanced control, where the third tab was getting clipped
            at 375px. From sm up they sit inline with the mode switch.
          */}
          <div
            role="group"
            aria-label="Planner mode"
            className="order-2 flex basis-full flex-wrap gap-1 rounded-full border-2 border-ink bg-paper p-1 sm:order-1 sm:flex-1 sm:flex-nowrap"
          >
            {PLANNER_TABS.map((tab) => {
              const Icon = tabIcons[tab.id];
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleTab(tab.id)}
                  aria-pressed={active}
                  className={cn(
                    "relative inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full px-3.5 py-2.5 text-xs font-bold transition-colors sm:text-sm",
                    active ? "text-ink" : "text-muted hover:text-ink",
                  )}
                >
                  {active ? (
                    <motion.span
                      layoutId="planner-tab-pill"
                      className="absolute inset-0 rounded-full border-2 border-ink bg-sun shadow-[2px_2px_0_var(--ink)]"
                      transition={
                        reduced ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 30 }
                      }
                      aria-hidden="true"
                    />
                  ) : null}
                  <Icon className="relative z-10 h-4 w-4" aria-hidden="true" />
                  <span className="relative z-10 whitespace-nowrap">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <details ref={detailsRef} className="relative order-1 ml-auto shrink-0 sm:order-2">
            <summary className="inline-flex min-h-[44px] cursor-pointer list-none items-center gap-2 rounded-full border-2 border-ink bg-card px-3 py-2.5 text-xs font-bold text-ink shadow-[2px_2px_0_var(--ink)] transition hover:bg-sun [&::-webkit-details-marker]:hidden">
              <Settings2 className="h-4 w-4 text-ember" aria-hidden="true" />
              <span className="hidden sm:inline">{advanced ? "Advanced Mode" : "Simple Mode"}</span>
              <span className="sm:hidden">{advanced ? "Advanced" : "Simple"}</span>
              <ChevronDown className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
            </summary>
            <div
              data-lenis-prevent
              className="absolute right-0 z-40 mt-2 w-72 rounded-2xl border-2 border-ink bg-card p-2 shadow-[5px_5px_0_var(--ink)]"
            >
              <button
                type="button"
                onClick={() => {
                  setAdvanced(true);
                  closeAdvancedMenu();
                }}
                className={cn(
                  "w-full rounded-xl px-3 py-2.5 text-left transition hover:bg-paper",
                  advanced && "bg-sun",
                )}
              >
                <span className="block text-xs font-bold text-ink">Advanced</span>
                <span className="mt-0.5 block text-[11px] text-muted">
                  Show all six sections, including health and documents.
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAdvanced(false);
                  closeAdvancedMenu();
                }}
                className={cn(
                  "mt-1 w-full rounded-xl px-3 py-2.5 text-left transition hover:bg-paper",
                  !advanced && "bg-sun",
                )}
              >
                <span className="block text-xs font-bold text-ink">Simple</span>
                <span className="mt-0.5 block text-[11px] text-muted">
                  Basics, budget and your unique idea. Less to fill in.
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  reset();
                  setError("");
                  closeAdvancedMenu();
                }}
                className="mt-1 flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-muted transition hover:bg-paper hover:text-ink"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Clear form
              </button>
            </div>
          </details>
        </div>

        {presetName ? (
          <div
            role="status"
            className="mt-3 flex items-start justify-between gap-2 rounded-2xl border-2 border-ink bg-sky/60 px-3 py-2 text-[11px] leading-relaxed text-ink"
          >
            <p>
              Started from the <span className="font-bold">{presetName}</span> idea. Change
              anything you like.
            </p>
            <button
              type="button"
              onClick={dismissPreset}
              aria-label="Dismiss preset message"
              className="shrink-0 rounded-full px-1 text-xs font-bold text-muted hover:text-ink"
            >
              ×
            </button>
          </div>
        ) : null}

        {activeTab === "surprise" ? (
          <div className="mt-3 rounded-2xl border-2 border-ink bg-sky/60 p-3">
            <p className="text-[11px] font-bold text-ink">
              Surprise Me uses only your starting point, dates or days, budget and group size.
            </p>
            <div className="mt-2 max-w-md">
              <RangeControl
                label="How unusual should it be?"
                options={UNUSUALNESS_OPTIONS}
                value={unusualnessLabel(request.unusualness)}
                onChange={(value) =>
                  setField(
                    "unusualness",
                    value === "Popular" ? 0 : value === "Offbeat" ? 50 : 100,
                  )
                }
                hint="Popular → Offbeat → Hidden gem. You can always ask for another."
              />
            </div>
          </div>
        ) : null}

        {activeTab === "discover" ? (
          <p className="mt-3 rounded-2xl border-2 border-ink bg-sky/60 px-3 py-2 text-[11px] text-ink">
            We&apos;ll compare three destinations and show the reasons, costs and travel time.
            No itinerary is built until you pick one.
          </p>
        ) : null}

        {activeTab === "plan" && !request.to ? (
          <p className="mt-3 rounded-2xl border-2 border-ink bg-sky/60 px-3 py-2 text-[11px] text-ink">
            No destination? No problem. We&apos;ll recommend three places first, then build the
            itinerary you choose.
          </p>
        ) : null}

        <div className="planner-grid mt-5 grid items-stretch gap-4 md:grid-cols-2 lg:grid-cols-3">
          <TripBasicsCard />
          <PeopleBudgetCard />
          {advanced ? (
            <>
              <InterestsCard />
              <HealthSafetyCard />
              <DocumentsCard />
              <ExtraOptionsCard />
            </>
          ) : (
            <div className="flex md:col-span-2 lg:col-span-1">
              <UniqueTripBox standalone />
            </div>
          )}
        </div>

        {warnings.length ? (
          <div
            role="status"
            className="mt-4 space-y-1.5 rounded-2xl border-2 border-warning/40 bg-warning-soft p-3 text-warning"
          >
            {warnings.map((warning) => (
              <p
                key={warning}
                className="flex items-start gap-2 text-[11px] leading-relaxed"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {warning}
              </p>
            ))}
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="status-danger mt-4 flex items-start gap-2 rounded-2xl px-3 py-2.5 text-xs leading-relaxed"
          >
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </div>
        ) : null}

        <div className="mt-5 flex flex-col gap-3 border-t-2 border-ink/20 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex max-w-xl items-start gap-2 text-[11px] leading-relaxed text-muted">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ember" aria-hidden="true" />
            <p>
              Your privacy is our priority. We only ask for the information we need to create
              the best travel plan for you. Nothing is sent anywhere until you press Generate.
            </p>
          </div>

          <div className="flex flex-col items-stretch gap-1.5 sm:items-end">
            {!inputPresent ? (
              <p className="text-[11px] text-muted">
                Add at least one detail to start — everything is optional.
              </p>
            ) : null}
            <Button
              type="submit"
              disabled={!inputPresent || loading}
              loading={loading}
              arrow={
                <Sparkles
                  className="h-4 w-4 transition-transform duration-150 group-hover:scale-110"
                  aria-hidden="true"
                />
              }
              className="w-full sm:w-auto"
            >
              {buttonLabel}
            </Button>
          </div>
        </div>
        </form>
      </div>

      {activeTab === "plan" && liveRequest && planStream.state.status !== "idle" ? (
        <LivePlan
          request={liveRequest}
          state={planStream.state}
          onCancel={() => {
            planStream.cancel();
            setLoading(false);
          }}
          onRetry={() => {
            if (liveBodyRef.current) void planStream.start(liveBodyRef.current);
          }}
        />
      ) : null}

      {/* Mobile-only sticky action. It submits the same form and mirrors the
          same disabled state; focusing any field slides it out of the way. */}
      <div className="planner-sticky fixed inset-x-3 bottom-3 z-40 lg:hidden" data-lenis-prevent>
        <button
          type="submit"
          form="planner-form"
          disabled={!inputPresent || loading}
          className="btn-primary w-full shadow-[4px_4px_0_var(--ink)]"
        >
          {buttonLabel}
          <Sparkles className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <GenerationOverlay
        open={loading && activeTab !== "plan"}
        onCancel={cancelGeneration}
        steps={overlaySteps}
      />
    </>
  );
}
