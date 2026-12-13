"use client";

import { create } from "zustand";

import type { PlannerTab } from "@/lib/constants";
import { emptyTripRequest, type TripRequest } from "@/lib/schemas/tripRequest";
import { readStoredAdvanced, writeStoredAdvanced } from "@/lib/storage";

type ArrayField =
  | "interests"
  | "travelModes"
  | "localTransport"
  | "accommodation"
  | "medicalConditions"
  | "ageGroups";

type PlannerState = {
  request: TripRequest;
  activeTab: PlannerTab;
  advanced: boolean;
  presetName: string;
  setField: <K extends keyof TripRequest>(key: K, value: TripRequest[K]) => void;
  applyRequest: (patch: Partial<TripRequest>) => void;
  applyPreset: (name: string, patch: Partial<TripRequest>) => void;
  dismissPreset: () => void;
  setHealth: (patch: Partial<NonNullable<TripRequest["health"]>>) => void;
  setDocuments: (patch: Partial<NonNullable<TripRequest["documents"]>>) => void;
  setExtras: (patch: Partial<NonNullable<TripRequest["extras"]>>) => void;
  toggleArray: (field: ArrayField, value: string, max?: number) => boolean;
  setTab: (tab: PlannerTab) => void;
  setAdvanced: (advanced: boolean) => void;
  hydrateAdvanced: () => void;
  reset: () => void;
};

function initialRequest(): TripRequest {
  return {
    ...emptyTripRequest,
    interests: [],
    travelModes: [...(emptyTripRequest.travelModes ?? [])],
    localTransport: [...(emptyTripRequest.localTransport ?? [])],
    accommodation: [...(emptyTripRequest.accommodation ?? [])],
    health: {
      ...emptyTripRequest.health,
      medicalConditions: [...(emptyTripRequest.health?.medicalConditions ?? [])],
      ageGroups: [],
    },
    documents: { ...emptyTripRequest.documents },
    extras: { ...emptyTripRequest.extras },
  };
}

export const usePlannerStore = create<PlannerState>()((set, get) => ({
  request: initialRequest(),
  activeTab: "plan",
  advanced: true,
  presetName: "",

  setField: (key, value) =>
    set((state) => ({
      request: { ...state.request, [key]: value },
    })),

  applyRequest: (patch) =>
    set((state) => ({
      request: { ...state.request, ...patch },
    })),

  applyPreset: (name, patch) =>
    set((state) => ({
      request: { ...state.request, ...patch },
      presetName: name,
    })),

  dismissPreset: () => set({ presetName: "" }),

  setHealth: (patch) =>
    set((state) => ({
      request: {
        ...state.request,
        health: { ...(state.request.health ?? {}), ...patch },
      },
    })),

  setDocuments: (patch) =>
    set((state) => ({
      request: {
        ...state.request,
        documents: { ...(state.request.documents ?? {}), ...patch },
      },
    })),

  setExtras: (patch) =>
    set((state) => ({
      request: {
        ...state.request,
        extras: { ...(state.request.extras ?? {}), ...patch },
      },
    })),

  toggleArray: (field, value, max) => {
    const state = get();
    const nested = field === "medicalConditions" || field === "ageGroups";
    const current = nested
      ? ((state.request.health?.[field] as string[] | undefined) ?? [])
      : ((state.request[field] as string[] | undefined) ?? []);
    const exclusive = value === "No preference" || value === "Any" || value === "None";
    const isSelected = current.includes(value);
    let next: string[];

    if (isSelected) {
      next = current.filter((item) => item !== value);
    } else if (exclusive) {
      next = [value];
    } else {
      const cleaned = current.filter(
        (item) => item !== "No preference" && item !== "Any" && item !== "None",
      );
      if (max && cleaned.length >= max) return false;
      next = [...cleaned, value];
    }

    if (nested) {
      set({
        request: {
          ...state.request,
          health: { ...(state.request.health ?? {}), [field]: next },
        },
        });
    } else {
      set({
        request: { ...state.request, [field]: next } as TripRequest,
        });
    }
    return true;
  },

  setTab: (tab) =>
    set((state) => ({
      activeTab: tab,
      request: { ...state.request, mode: tab },
    })),

  setAdvanced: (advanced) => {
    writeStoredAdvanced(advanced);
    set({ advanced });
  },

  hydrateAdvanced: () => {
    const stored = readStoredAdvanced();
    if (stored !== null) {
      set({ advanced: stored });
      return;
    }
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      set({ advanced: false });
    }
  },

  reset: () =>
    set({
      request: initialRequest(),
      activeTab: "plan",
      presetName: "",
    }),
}));
