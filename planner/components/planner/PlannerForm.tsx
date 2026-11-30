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
import { discoverAndStore, generatePlanAndSave, surpriseFlow } from "@/lib/client/flows";
import { passportExpiryWarning } from "@/lib/dates";
import { hasUserInput } from "@/lib/tripInput";
import { cn, errorMessage, stripEmpty } from "@/lib/utils";
import type { TripRequest } from "@/lib/schemas/tripRequest";
import { usePlannerStore } from "@/store/planner";
import { GenerationOverlay } from "@/components/planner/GenerationOverlay";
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
  const setField = usePlannerStore((state) => state.setField);
  const setTab = usePlannerStore((state) => state.setTab);
  const setAdvanced = usePlannerStore((state) => state.setAdvanced);
  const hydrateAdvanced = usePlannerStore((state) => state.hydrateAdvanced);
  const reset = usePlannerStore((state) => state.reset);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const reduced = useReducedMotion();
  const controllerRef = useRef<AbortController | null>(null);
  const detailsRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    hydrateAdvanced();
  }, [hydrateAdvanced]);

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
        const result = await generatePlanAndSave(
          clean,
          { name: clean.to },
          controller.signal,
        );
        router.push(`/plan/${result.id}`);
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

  return (
    <>
      <form
        onSubmit={handleSubmit}
        aria-label="WanderWise planner"
        className="glass relative p-3 sm:p-5 lg:p-6"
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
            className="order-2 flex basis-full flex-wrap gap-1.5 py-1 sm:order-1 sm:flex-1 sm:flex-nowrap"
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
                    "relative inline-flex shrink-0 items-center gap-2 rounded-full px-3.5 py-2.5 text-xs font-semibold transition-colors sm:text-sm",
                    active
                      ? "text-primary-foreground"
                      : "border border-border bg-white/50 text-muted hover:border-violet-200 hover:bg-white/80 hover:text-ink",
                  )}
                >
                  {active ? (
                    <motion.span
                      layoutId="planner-tab-pill"
                      className="absolute inset-0 rounded-full bg-gradient-to-br from-primary to-accent-strong shadow-lg shadow-primary/25"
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
            <summary className="inline-flex cursor-pointer list-none items-center gap-2 rounded-full border border-border bg-white/50 px-3 py-2.5 text-xs font-semibold text-ink transition hover:border-violet-200 hover:bg-white/80 [&::-webkit-details-marker]:hidden">
              <Settings2 className="h-4 w-4 text-primary" aria-hidden="true" />
              <span className="hidden sm:inline">{advanced ? "Advanced Mode" : "Simple Mode"}</span>
              <span className="sm:hidden">{advanced ? "Advanced" : "Simple"}</span>
              <ChevronDown className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
            </summary>
            <div className="glass absolute right-0 z-40 mt-2 w-72 p-2 shadow-lift">
              <button
                type="button"
                onClick={() => {
                  setAdvanced(true);
                  closeAdvancedMenu();
                }}
                className={cn(
                  "w-full rounded-xl px-3 py-2.5 text-left transition hover:bg-accent-soft/60",
                  advanced && "bg-accent-soft/70",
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
                  "mt-1 w-full rounded-xl px-3 py-2.5 text-left transition hover:bg-accent-soft/60",
                  !advanced && "bg-accent-soft/70",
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
                className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-muted transition hover:bg-white/60 hover:text-ink"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Clear form
              </button>
            </div>
          </details>
        </div>

        {activeTab === "surprise" ? (
          <div className="mt-3 rounded-2xl border border-primary/15 bg-accent-soft/40 p-3">
            <p className="text-[11px] font-semibold text-primary">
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
          <p className="mt-3 rounded-2xl bg-white/40 px-3 py-2 text-[11px] text-muted ">
            We&apos;ll compare three destinations and show the reasons, costs and travel time.
            No itinerary is built until you pick one.
          </p>
        ) : null}

        {activeTab === "plan" && !request.to ? (
          <p className="mt-3 rounded-2xl bg-white/40 px-3 py-2 text-[11px] text-muted ">
            No destination? No problem. We&apos;ll recommend three places first, then build the
            itinerary you choose.
          </p>
        ) : null}

        <div className="mt-5 grid items-stretch gap-4 md:grid-cols-2 lg:grid-cols-3">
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
            className="mt-4 space-y-1.5 rounded-2xl border border-border bg-accent-soft p-3  "
          >
            {warnings.map((warning) => (
              <p
                key={warning}
                className="flex items-start gap-2 text-[11px] leading-relaxed text-ink "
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

        <div className="mt-5 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between ">
          <div className="flex max-w-xl items-start gap-2 text-[11px] leading-relaxed text-muted">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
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
            <button
              type="submit"
              disabled={!inputPresent || loading}
              className="btn-primary group w-full sm:w-auto"
            >
              {buttonLabel}
              <Sparkles
                className="h-4 w-4 transition-transform duration-150 group-hover:scale-110"
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      </form>

      <GenerationOverlay open={loading} onCancel={cancelGeneration} steps={overlaySteps} />
    </>
  );
}
