"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { BudgetComputation } from "@/lib/budget/compute";
import type { PlanMeta, PlanStreamEvent, PlanStageName, PlanSectionStatus } from "@/lib/plan/generate";
import type { CleanFoodDay, CleanHotel, CleanTransport } from "@/lib/enrichment/sanitize";
import type { DayPlan, TripPlan } from "@/lib/schemas/plan";
import { streamPlan, type PlanStreamBody } from "@/lib/client/plan-stream";

export type LiveSection<T> = {
  data: T;
  status: PlanSectionStatus["status"];
  source: PlanSectionStatus["source"];
};

export type LivePlanState = {
  status: "idle" | "streaming" | "done" | "error";
  stages: Partial<Record<PlanStageName, "started" | "done" | "degraded">>;
  places: { total: number; google: number; ai: number; requests: number; cached: boolean } | null;
  stay: LiveSection<{ options: CleanHotel[]; note: string | null; checkedAt: string | null }> | null;
  transport: LiveSection<{ options: CleanTransport[]; note: string | null; checkedAt: string | null }> | null;
  food: LiveSection<{ mustTry: string[]; days: CleanFoodDay[]; note: string | null; checkedAt: string | null }> | null;
  itinerary: DayPlan[] | null;
  budget: BudgetComputation | null;
  plan: TripPlan | null;
  meta: PlanMeta | null;
  error: string;
};

const EMPTY_STATE: LivePlanState = {
  status: "idle",
  stages: {},
  places: null,
  stay: null,
  transport: null,
  food: null,
  itinerary: null,
  budget: null,
  plan: null,
  meta: null,
  error: "",
};

const STAGE_LABEL: Record<PlanStageName, string> = {
  places: "Finding places…",
  routing: "Checking distances…",
  optimizing: "Optimising the route…",
  writing: "Planning your days…",
  enriching: "Finding hotels, transport and food…",
};

export function stageMessage(stages: LivePlanState["stages"]): string {
  if (stages.enriching === "started") return STAGE_LABEL.enriching;
  if (stages.writing === "started") return STAGE_LABEL.writing;
  if (stages.optimizing === "started") return STAGE_LABEL.optimizing;
  if (stages.routing === "started") return STAGE_LABEL.routing;
  if (stages.places === "started") return STAGE_LABEL.places;
  return "Building your plan…";
}

function reduce(state: LivePlanState, event: PlanStreamEvent): LivePlanState {
  switch (event.type) {
    case "stage":
      return {
        ...state,
        stages: { ...state.stages, [event.name]: event.status },
      };
    case "places":
      return { ...state, places: event.pool };
    case "enrichment:stay":
      return {
        ...state,
        stay: { data: event.data, status: event.status, source: event.source },
      };
    case "enrichment:transport":
      return {
        ...state,
        transport: { data: event.data, status: event.status, source: event.source },
      };
    case "enrichment:food":
      return {
        ...state,
        food: { data: event.data, status: event.status, source: event.source },
      };
    case "itinerary":
      return { ...state, itinerary: event.days };
    case "budget":
      return { ...state, budget: event.budget };
    case "done":
      return { ...state, status: "done", plan: event.plan, meta: event.meta };
    case "error":
      return { ...state, status: "error", error: event.error };
    default:
      return state;
  }
}

/**
 * One in-flight plan request per submit. The request ID is held in a module
 * map so a React strict-mode remount, a double click or a tab switch cannot
 * start a second expensive plan.
 */
const inFlight = new Map<string, { startedAt: number }>();

/** Exported for tests and for the duplicate-request guard assertion. */
export function planRequestInFlightCount(): number {
  return inFlight.size;
}

/**
 * The single-request guard. A second submit with the same body, a strict-mode
 * remount or a tab switch gets `false` and must not start another plan.
 */
export function beginPlanRequest(key: string): boolean {
  if (inFlight.has(key)) return false;
  inFlight.set(key, { startedAt: Date.now() });
  return true;
}

export function endPlanRequest(key: string): void {
  inFlight.delete(key);
}

/** The pure event reducer, exported so the UI state can be tested without React. */
export function applyPlanEvent(
  state: LivePlanState,
  event: PlanStreamEvent,
): LivePlanState {
  return reduce(state, event);
}

export function usePlanStream(options: {
  onDone?: (plan: TripPlan, meta: PlanMeta) => void | Promise<void>;
} = {}) {
  const [state, setState] = useState<LivePlanState>(EMPTY_STATE);
  const controller = useRef<AbortController | null>(null);
  const activeKey = useRef<string | null>(null);
  const onDoneRef = useRef(options.onDone);
  onDoneRef.current = options.onDone;

  const cancel = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    if (activeKey.current) endPlanRequest(activeKey.current);
    activeKey.current = null;
    setState((current) =>
      current.status === "streaming" ? { ...current, status: "idle", error: "" } : current,
    );
  }, []);

  useEffect(
    () => () => {
      // Leaving the page aborts the browser request. The server lets in-flight
      // work finish and cache; it only stops starting new calls.
      controller.current?.abort();
      if (activeKey.current) endPlanRequest(activeKey.current);
      activeKey.current = null;
    },
    [],
  );

  const start = useCallback(
    async (body: PlanStreamBody) => {
      const key = JSON.stringify(body);
      if (controller.current || !beginPlanRequest(key)) return;

      const abort = new AbortController();
      controller.current = abort;
      activeKey.current = key;
      setState({ ...EMPTY_STATE, status: "streaming" });

      try {
        const result = await streamPlan(body, {
          signal: abort.signal,
          onEvent: (event) => {
            setState((current) => reduce(current, event));
          },
        });
        setState((current) => reduce(current, { type: "done", plan: result.plan, meta: result.meta }));
        await onDoneRef.current?.(result.plan, result.meta);
      } catch (error) {
        if (abort.signal.aborted) {
          setState((current) =>
            current.status === "streaming" ? { ...current, status: "idle" } : current,
          );
        } else {
          setState((current) => ({
            ...current,
            status: "error",
            error: error instanceof Error ? error.message : "The plan could not be created.",
          }));
        }
      } finally {
        if (controller.current === abort) controller.current = null;
        endPlanRequest(key);
        if (activeKey.current === key) activeKey.current = null;
      }
    },
    [],
  );

  const reset = useCallback(() => {
    if (controller.current) return;
    setState(EMPTY_STATE);
  }, []);

  return { state, start, cancel, reset };
}
