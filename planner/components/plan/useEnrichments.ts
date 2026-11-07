"use client";

import { useEffect, useRef, useState } from "react";

import {
  runFoodEnrichment,
  runHotelEnrichment,
  runTransportEnrichment,
  runWeatherEnrichment,
} from "@/lib/client/api";
import type {
  FoodEnrichment,
  HotelEnrichment,
  TransportEnrichment,
} from "@/lib/schemas/enrichment";
import type { WeatherResult } from "@/lib/schemas/weather";
import type { TripPlan } from "@/lib/schemas/plan";
import type { TripRequest } from "@/lib/schemas/tripRequest";
import { errorMessage } from "@/lib/utils";

export type EnrichmentState<T> = {
  data: T | null;
  loading: boolean;
  error: string;
  retry: () => void;
};

type Kind = "hotels" | "transport" | "food" | "weather";

function useEnrichment<T>(
  kind: Kind,
  plan: TripPlan,
  request: TripRequest,
  enabled = true,
): EnrichmentState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const planRef = useRef(plan);
  const requestRef = useRef(request);

  useEffect(() => {
    planRef.current = plan;
    requestRef.current = request;
  }, [plan, request]);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let active = true;

    const run = async () => {
      setLoading(true);
      setError("");
      try {
        const payload =
          kind === "hotels"
            ? await runHotelEnrichment(requestRef.current, planRef.current, controller.signal)
            : kind === "transport"
              ? await runTransportEnrichment(requestRef.current, planRef.current, controller.signal)
              : kind === "food"
                ? await runFoodEnrichment(requestRef.current, planRef.current, controller.signal)
                : await runWeatherEnrichment(requestRef.current, planRef.current, controller.signal);
        if (active) setData(payload as T);
      } catch (caught) {
        if (!active || controller.signal.aborted) return;
        setError(errorMessage(caught));
        setData(null);
      } finally {
        if (active) setLoading(false);
      }
    };

    void run();
    return () => {
      active = false;
      controller.abort();
    };
    // Scalar dependencies deliberately exclude budget edits, which would
    // otherwise trigger a new Tavily/Gemini request after every selection.
  }, [
    kind,
    plan.id,
    plan.destination.name,
    plan.facts.days,
    plan.facts.tripType,
    request.from,
    request.budget,
    request.budgetMode,
    request.travelType,
    request.foodPreference,
    request.health?.dietaryRestrictions,
    request.health?.allergies,
    reloadKey,
    enabled,
  ]);

  function retry() {
    setLoading(true);
    setError("");
    setReloadKey((key) => key + 1);
  }

  return { data, loading, error, retry };
}

export function useEnrichments(
  plan: TripPlan,
  request: TripRequest,
  expensiveEnabled = true,
) {
  const hotels = useEnrichment<HotelEnrichment>("hotels", plan, request, expensiveEnabled);
  const transport = useEnrichment<TransportEnrichment>(
    "transport",
    plan,
    request,
    expensiveEnabled,
  );
  const food = useEnrichment<FoodEnrichment>("food", plan, request, expensiveEnabled);
  // Weather is free; keep it eager so the day chips are ready.
  const weather = useEnrichment<WeatherResult>("weather", plan, request, true);
  return { hotels, transport, food, weather };
}
