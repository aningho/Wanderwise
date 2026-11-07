"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  CalendarDays,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  HardDrive,
  Info,
  Loader2,
  LockKeyhole,
  Pencil,
  Plus,
  Save,
  Trash2,
  Users,
  X,
} from "lucide-react";

import { budgetStatusLabel, formatINR } from "@/lib/budget";
import { formatDate, formatDateRange } from "@/lib/dates";
import {
  deleteTrip,
  duplicateTrip,
  guestTripCount,
  listTrips,
  renameTrip,
  type SavedTrip,
} from "@/lib/trips";
import { cn, errorMessage } from "@/lib/utils";
import { useAuth } from "@/components/auth/AuthProvider";
import { Modal } from "@/components/ui/Modal";

function BudgetIcon({ status }: { status: "within" | "over" | "unset" }) {
  if (status === "over") return <AlertTriangle className="h-3 w-3" aria-hidden="true" />;
  if (status === "within") return <CheckCircle2 className="h-3 w-3" aria-hidden="true" />;
  return <Info className="h-3 w-3" aria-hidden="true" />;
}

export function TripsPageClient() {
  const { user, loading: authLoading, configured } = useAuth();
  const [trips, setTrips] = useState<SavedTrip[]>([]);
  const [loading, setLoading] = useState(true);
  const [oldTripCount, setOldTripCount] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<SavedTrip | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setOldTripCount(guestTripCount()), 0);
    return () => window.clearTimeout(timer);
  }, [authLoading, user]);

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      return;
    }

    let active = true;

    const load = () => {
      setLoading(true);
      listTrips()
        .then((next) => {
          if (!active) return;
          setTrips(next);
          setLoading(false);
        })
        .catch((caught) => {
          if (!active) return;
          setError(errorMessage(caught));
          setLoading(false);
        });
    };

    load();
    window.addEventListener("wanderwise:trips-changed", load);
    return () => {
      active = false;
      window.removeEventListener("wanderwise:trips-changed", load);
    };
  }, [authLoading, user]);

  function startRename(trip: SavedTrip) {
    setRenamingId(trip.id);
    setRenameValue(trip.title);
  }

  async function saveRename() {
    if (!renamingId) return;
    const id = renamingId;
    const clean = renameValue.trim();
    if (!clean) return;

    const previous = trips;
    setTrips((current) => {
      const changed = current.find((trip) => trip.id === id);
      if (!changed) return current;
      return [
        { ...changed, title: clean },
        ...current.filter((trip) => trip.id !== id),
      ];
    });
    setRenamingId(null);
    setError("");
    setNotice("");

    try {
      const updated = await renameTrip(id, clean);
      if (!updated) throw new Error("That trip no longer exists.");
      setTrips((current) => [
        updated,
        ...current.filter((trip) => trip.id !== id),
      ]);
      setNotice("Trip renamed.");
    } catch (caught) {
      setTrips(previous);
      setError(errorMessage(caught));
    }
  }

  async function duplicate(id: string) {
    if (busyId) return;
    setBusyId(id);
    setError("");
    setNotice("");
    try {
      const copy = await duplicateTrip(id);
      if (!copy) throw new Error("That trip no longer exists.");
      setTrips((current) => [copy, ...current]);
      setNotice("Trip duplicated.");
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    const previous = trips;
    setTrips((current) => current.filter((trip) => trip.id !== target.id));
    setDeleteTarget(null);
    setError("");
    setNotice("");

    try {
      await deleteTrip(target.id);
      setNotice("Trip deleted.");
    } catch (caught) {
      setTrips(previous);
      setError(errorMessage(caught));
    }
  }

  if (authLoading) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6" aria-busy="true">
        <div className="glass h-32 animate-pulse" aria-label="Checking your session" />
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="glass h-56 animate-pulse p-5">
              <div className="h-3 w-24 rounded bg-accent-soft" />
              <div className="mt-3 h-6 w-44 rounded bg-accent-soft" />
              <div className="mt-4 h-20 rounded-xl bg-accent-soft/70" />
            </div>
          ))}
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <div className="glass p-8 text-center sm:p-10">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-accent-soft text-primary">
            <LockKeyhole className="h-7 w-7" aria-hidden="true" />
          </span>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-ink">
            You&apos;re not signed in
          </h1>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-muted">
            My Trips keeps your saved travel plans in one place. Sign in to see them, or create a
            free account to start saving.
          </p>

          <ul className="mx-auto mt-5 max-w-md space-y-2 text-left">
            {[
              "Save any plan with one click",
              "Open your trips on any phone or computer",
              "Rename, edit and organise your trips",
            ].map((benefit) => (
              <li key={benefit} className="flex items-start gap-2 text-sm text-ink">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                {benefit}
              </li>
            ))}
          </ul>

          {configured ? (
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <Link href="/login?next=%2Ftrips" className="btn-primary text-xs">
                Sign in
              </Link>
              <Link href="/signup?next=%2Ftrips" className="btn-secondary text-xs">
                Create account
              </Link>
            </div>
          ) : (
            <p className="status-warning mx-auto mt-6 max-w-lg rounded-xl px-3 py-2 text-xs leading-relaxed">
              Sign-in is not available right now because Supabase is not configured on this
              deployment. You can still plan and view trips for the current browser tab.
            </p>
          )}

          <p className="mt-5 text-xs">
            <Link
              href="/planner"
              className="inline-flex items-center gap-1 font-semibold text-muted underline-offset-2 hover:text-primary hover:underline"
            >
              Just exploring? Plan a trip without an account
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </p>

          {oldTripCount > 0 ? (
            <p className="status-warning mt-5 rounded-xl px-3 py-2 text-xs leading-relaxed">
              We found {oldTripCount} trip{oldTripCount === 1 ? "" : "s"} saved on this device. Sign
              in to add them to your account.
            </p>
          ) : null}
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent">Your library</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            My Trips
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
            Synced to your account, so your trips follow you to other devices.
          </p>
        </div>
        <Link href="/planner" className="btn-primary text-xs">
          <Plus className="h-4 w-4" aria-hidden="true" />
          Plan a new trip
        </Link>
      </div>

      {error ? (
        <p role="alert" className="status-danger mb-4 rounded-2xl px-3 py-2 text-xs leading-relaxed">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" aria-live="polite" className="status-success mb-4 rounded-2xl px-3 py-2 text-xs">
          {notice}
        </p>
      ) : null}

      {loading ? (
        <div className="grid gap-3 md:grid-cols-2" aria-label="Loading saved trips">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="glass h-64 animate-pulse p-5">
              <div className="h-3 w-24 rounded bg-accent-soft" />
              <div className="mt-3 h-6 w-44 rounded bg-accent-soft" />
              <div className="mt-4 h-20 rounded-xl bg-accent-soft/70" />
              <div className="mt-4 h-8 w-32 rounded-xl bg-accent-soft/70" />
            </div>
          ))}
        </div>
      ) : !trips.length ? (
        <div className="glass p-10 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-accent-soft text-accent">
            <Bookmark className="h-7 w-7" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-2xl font-extrabold text-ink">No saved trips yet. Plan one!</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
            Generate a plan and save it with one click. Your trips stay in your account and open on
            any device.
          </p>
          <Link href="/planner" className="btn-primary mt-5 text-xs">
            Start planning
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {trips.map((trip) => {
            const budget = trip.plan.budget;
            const budgetStatus =
              budget.status === "over" ? "over" : budget.status === "within" ? "within" : "unset";
            return (
              <article key={trip.id} className="glass flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-accent">
                      {trip.source === "cloud" ? (
                        <Cloud className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <HardDrive className="h-3 w-3" aria-hidden="true" />
                      )}
                      {trip.plan.destination.name} · {trip.plan.destination.region}
                    </p>
                    {renamingId === trip.id ? (
                      <div className="mt-1 flex items-center gap-1.5">
                        <label htmlFor={`rename-${trip.id}`} className="sr-only">
                          Trip name
                        </label>
                        <input
                          id={`rename-${trip.id}`}
                          value={renameValue}
                          onChange={(event) => setRenameValue(event.target.value)}
                          maxLength={100}
                          autoFocus
                          className="glass-input px-2 py-1 text-sm font-bold"
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              void saveRename();
                            }
                            if (event.key === "Escape") setRenamingId(null);
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => void saveRename()}
                          aria-label="Save trip name"
                          className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-primary-foreground"
                        >
                          <Save className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingId(null)}
                          aria-label="Cancel rename"
                          className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-white/60"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <h2 className="mt-0.5 truncate text-lg font-extrabold text-ink">{trip.title}</h2>
                    )}
                    <p className="mt-1 text-[11px] text-muted">
                      Last updated {formatDate(trip.updatedAt.slice(0, 10))}
                    </p>
                  </div>
                  {trip.mock ? (
                    <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[9px] font-semibold text-ink">
                      sample
                    </span>
                  ) : null}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-white/45 p-2.5">
                    <p className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wide text-muted">
                      <CalendarDays className="h-3 w-3" aria-hidden="true" />
                      Dates
                    </p>
                    <p className="mt-0.5 text-[11px] font-semibold text-ink">
                      {formatDateRange(trip.plan.facts.startDate, trip.plan.facts.endDate)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/45 p-2.5">
                    <p className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wide text-muted">
                      <Users className="h-3 w-3" aria-hidden="true" />
                      Trip length
                    </p>
                    <p className="mt-0.5 text-[11px] font-semibold text-ink">
                      {trip.plan.facts.days} day{trip.plan.facts.days === 1 ? "" : "s"} ·{" "}
                      {trip.plan.facts.travellers} traveller
                      {trip.plan.facts.travellers === 1 ? "" : "s"}
                    </p>
                  </div>
                </div>

                <p
                  className={cn(
                    "mt-2 inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-semibold",
                    budgetStatus === "over"
                      ? "border border-amber-300 bg-amber-50 text-amber-800"
                      : budgetStatus === "within"
                        ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "bg-white/60 text-muted",
                  )}
                >
                  <BudgetIcon status={budgetStatus} />
                  {budgetStatusLabel(budget)} · {formatINR(budget.totalGroup.amount)} group estimate
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-1.5">
                  <Link href={`/plan/${trip.id}`} className="btn-primary px-3 py-2 text-[11px]">
                    Open plan
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => startRename(trip)}
                    className="btn-secondary px-2.5 py-2 text-[11px]"
                  >
                    <Pencil className="h-3 w-3" aria-hidden="true" />
                    Rename
                  </button>
                  <button
                    type="button"
                    onClick={() => void duplicate(trip.id)}
                    disabled={busyId === trip.id}
                    className="btn-secondary px-2.5 py-2 text-[11px]"
                  >
                    {busyId === trip.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3 w-3" aria-hidden="true" />
                    )}
                    Duplicate
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteTarget(trip);
                      setRenamingId(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-[11px] font-semibold text-muted transition hover:bg-accent-soft hover:text-ink"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    Delete
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <p className="mt-6 text-center text-[10px] leading-relaxed text-muted">
        Cloud trips are protected by row-level security. Other accounts cannot read them.
      </p>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete this trip?"
        description="This cannot be undone."
      >
        <p className="text-sm leading-relaxed text-ink">
          <span className="font-semibold">{deleteTarget?.title}</span> will be removed
          {deleteTarget?.source === "cloud" ? " from your account" : " from this device"}.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setDeleteTarget(null)} className="btn-secondary text-xs">
            Cancel
          </button>
          <button type="button" onClick={() => void confirmDelete()} className="btn-primary text-xs">
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Delete trip
          </button>
        </div>
      </Modal>
    </main>
  );
}
