"use client";

import { useState } from "react";
import Link from "next/link";
import { Compass, MapPinOff, Sparkles } from "lucide-react";

import type { TripPlan } from "@/lib/schemas/plan";
import { getTrip, saveNewTrip, updateTripPlan, type SavedTrip } from "@/lib/storage";
import { PlanView } from "@/components/plan/PlanView";

export function PlanPageClient({ id }: { id: string }) {
  const [trip, setTrip] = useState<SavedTrip | null>(() => (id ? getTrip(id) : null));

  if (!trip) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
        <div className="glass p-8 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-accent-soft text-accent">
            <MapPinOff className="h-7 w-7" aria-hidden="true" />
          </span>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-ink">
            This plan isn&apos;t in this browser
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
            Saved trips live in localStorage on this device. The plan may have been generated in
            another browser, cleared by your browser settings, or opened from a different device.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/#planner" className="btn-primary">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Plan a new trip
            </Link>
            <Link href="/trips" className="btn-secondary">
              <Compass className="h-4 w-4 text-accent" aria-hidden="true" />
              View My Trips
            </Link>
          </div>
        </div>
      </main>
    );
  }

  function persistPlan(plan: TripPlan) {
    if (!trip) return;
    const updated = updateTripPlan(trip.id, plan);
    if (updated) {
      setTrip(updated);
      return;
    }
    const saved = saveNewTrip({ ...plan, id: trip.id }, trip.request, trip.mock);
    setTrip(saved);
  }

  function saveNow() {
    if (!trip) return;
    const updated = updateTripPlan(trip.id, trip.plan);
    if (updated) setTrip(updated);
    else {
      const saved = saveNewTrip(
        { ...trip.plan, id: trip.id },
        trip.request,
        trip.mock,
      );
      setTrip(saved);
    }
  }

  return <PlanView trip={trip} onPlanChange={persistPlan} onSave={saveNow} />;
}
