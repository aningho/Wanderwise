"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Compass, Loader2, MapPinOff, Sparkles } from "lucide-react";

import type { TripPlan } from "@/lib/schemas/plan";
import type { TripRequest } from "@/lib/schemas/tripRequest";
import { getTrip, saveTrip, type SavedTrip } from "@/lib/trips";
import { errorMessage } from "@/lib/utils";
import { useAuth } from "@/components/auth/AuthProvider";
import { PlanView } from "@/components/plan/PlanView";
import { Modal } from "@/components/ui/Modal";

const PENDING_KEY = "wanderwise:pending-save";

type PendingSave = {
  plan: TripPlan;
  request: TripRequest;
  checklist?: Record<string, boolean>;
  mock?: boolean;
};

type SaveStatus = "idle" | "saving" | "saved" | "error";

export function PlanPageClient({ id }: { id: string }) {
  const router = useRouter();
  const { user, loading: authLoading, configured } = useAuth();
  const [trip, setTrip] = useState<SavedTrip | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [saveError, setSaveError] = useState("");
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [toast, setToast] = useState("");
  const saveTimer = useRef<number | null>(null);
  const toastTimer = useRef<number | null>(null);
  const pendingHandled = useRef(false);

  useEffect(() => {
    let active = true;
    getTrip(id)
      .then((found) => {
        if (!active) return;
        setTrip(found);
        setSaveStatus(found?.source === "cloud" ? "saved" : "idle");
        setLoading(false);
      })
      .catch((error) => {
        if (!active) return;
        setLoadError(errorMessage(error));
        setLoading(false);
      });

    return () => {
      active = false;
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, [id]);

  // Finish a save that was paused while the guest signed in.
  useEffect(() => {
    if (!user || !trip || pendingHandled.current) return;

    let pending: PendingSave | null = null;
    try {
      const raw = window.sessionStorage.getItem(PENDING_KEY);
      pending = raw ? (JSON.parse(raw) as PendingSave) : null;
    } catch {
      pending = null;
    }
    if (!pending || pending.plan.id !== trip.id) return;

    pendingHandled.current = true;
    let active = true;

    saveTrip({
      plan: pending.plan,
      request: pending.request,
      checklist: pending.checklist ?? trip.checklist,
      mock: pending.mock,
    })
      .then((saved) => {
        if (!active) return;
        setTrip(saved);
        setSaveStatus("saved");
        setSaveError("");
        setToast("Trip saved to My Trips.");
        try {
          window.sessionStorage.removeItem(PENDING_KEY);
        } catch {
          // Nothing else to do.
        }
      })
      .catch((error) => {
        if (!active) return;
        setSaveStatus("error");
        setSaveError(errorMessage(error));
      });

    return () => {
      active = false;
    };
  }, [user, trip]);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 2800);
  }

  function scheduleSave(nextTrip: SavedTrip) {
    setTrip(nextTrip);
    setSaveStatus(nextTrip.source === "cloud" ? "saving" : "idle");
    setSaveError("");

    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(async () => {
      try {
        const saved = await saveTrip({
          plan: nextTrip.plan,
          request: nextTrip.request,
          checklist: nextTrip.checklist,
          mock: nextTrip.mock,
        });
        setTrip(saved);
        setSaveStatus(saved.source === "cloud" ? "saved" : "idle");
      } catch (error) {
        setSaveStatus("error");
        setSaveError(errorMessage(error));
        showToast("Could not save. Your changes are still on screen.");
      }
    }, 1000);
  }

  async function persistNow(message?: string) {
    if (!trip) return;
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    setSaveStatus("saving");
    setSaveError("");

    try {
      const saved = await saveTrip({
        plan: trip.plan,
        request: trip.request,
        checklist: trip.checklist,
        mock: trip.mock,
      });
      setTrip(saved);
      setSaveStatus("saved");
      showToast(message ?? (saved.source === "cloud" ? "Trip saved to My Trips." : "Saved for this session."));
    } catch (error) {
      setSaveStatus("error");
      setSaveError(errorMessage(error));
      showToast("Could not save. Your changes are still on screen.");
    }
  }

  function handlePlanChange(plan: TripPlan) {
    if (!trip) return;
    scheduleSave({ ...trip, plan });
  }

  function handleChecklistChange(checklist: Record<string, boolean>) {
    if (!trip) return;
    scheduleSave({ ...trip, checklist });
  }

  function saveNow() {
    if (!trip || authLoading) return;
    if (!user) {
      setSaveDialogOpen(true);
      return;
    }
    void persistNow();
  }

  function goToLogin(mode: "signin" | "signup") {
    if (!trip) return;
    try {
      window.sessionStorage.setItem(
        PENDING_KEY,
        JSON.stringify({
          plan: trip.plan,
          request: trip.request,
          checklist: trip.checklist,
          mock: trip.mock,
        } satisfies PendingSave),
      );
    } catch {
      // The plan is already in sessionStorage; login can still continue.
    }
    setSaveDialogOpen(false);
    const path = mode === "signup" ? "/signup" : "/login";
    router.push(`${path}?next=${encodeURIComponent(`/plan/${trip.id}`)}`);
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
        <div className="glass grid min-h-64 place-items-center p-8">
          <div className="text-center">
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-ember" aria-hidden="true" />
            <p className="mt-3 text-xs font-semibold text-muted">Loading your trip…</p>
          </div>
        </div>
      </main>
    );
  }

  if (!trip) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
        {loadError ? (
          <p role="alert" className="status-danger mb-4 rounded-2xl px-3 py-2 text-xs">
            {loadError}
          </p>
        ) : null}
        <div className="glass p-8 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-accent-soft text-accent">
            <MapPinOff className="h-7 w-7" aria-hidden="true" />
          </span>
          <h1 className="display mt-4 text-[clamp(2.5rem,6vw,4.5rem)] leading-[0.9] text-ink">
            Trip not found
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
            This trip does not exist, belongs to another account, or was removed. Guest trips live
            only in the browser where they were created.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/planner" className="btn-primary">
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

  return (
    <>
      <PlanView
        trip={trip}
        onPlanChange={handlePlanChange}
        onChecklistChange={handleChecklistChange}
        onSave={saveNow}
        saveStatus={saveStatus}
        saveError={saveError}
        savedLabel={trip.source === "cloud" ? "your account" : "this session"}
        isGuest={!user}
      />

      <Modal
        open={saveDialogOpen}
        onClose={() => setSaveDialogOpen(false)}
        title="Sign in to save this trip"
      >
        <p className="text-sm leading-relaxed text-ink">
          Your plan is ready, but saving needs a free WanderWise account so we can keep it safe
          for you. Sign in or create an account and we&apos;ll bring you right back to this plan.
        </p>

        {!configured ? (
          <p className="status-warning mt-3 rounded-xl px-3 py-2 text-xs leading-relaxed">
            Sign-in is not configured on this deployment. You can keep viewing this plan, but it
            will disappear when you close the tab.
          </p>
        ) : null}

        <div className="mt-4 space-y-2">
          {configured ? (
            <>
              <button
                type="button"
                onClick={() => goToLogin("signin")}
                className="btn-primary w-full text-xs"
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => goToLogin("signup")}
                className="btn-secondary w-full text-xs"
              >
                Create account
              </button>
            </>
          ) : null}
          <button
            type="button"
            onClick={() => setSaveDialogOpen(false)}
            className="w-full rounded-xl px-3 py-2 text-xs font-semibold text-muted transition hover:bg-accent-soft hover:text-ink"
          >
            Not now
          </button>
        </div>
      </Modal>

      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-[1000] max-w-sm rounded-2xl border-2 border-ink bg-sun px-4 py-3 text-xs font-bold text-ink shadow-[5px_5px_0_var(--ink)]"
        >
          {toast}
        </div>
      ) : null}
    </>
  );
}
