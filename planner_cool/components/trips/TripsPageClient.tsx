"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import { Flip } from "gsap/Flip";
import { ScrollTrigger } from "gsap/ScrollTrigger";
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
import { formatInrAmount } from "@/lib/currency/rates";
import { deleteDraft, listDrafts, type PackageDraft } from "@/lib/drafts";
import { getPackage } from "@/lib/presets/packages";
import { priceForConfig } from "@/lib/presets/pricing";
import { presetPlannerHref } from "@/lib/presets/url";
import { formatDate, formatDateRange } from "@/lib/dates";
import {
  deleteTrip,
  duplicateTrip,
  guestTripCount,
  listTrips,
  renameTrip,
  type SavedTrip,
} from "@/lib/trips";
import {
  removeTripLocally,
  restoreTripLocally,
  shouldShowAuthSkeleton,
  shouldShowEmptyState,
} from "@/lib/trips/list-state";
import { cn, errorMessage } from "@/lib/utils";
import { useAuth } from "@/components/auth/AuthProvider";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/wander";
import { Suitcase } from "@/components/illustrations/Suitcase";
import { Compass as CompassIllustration } from "@/components/illustrations/Compass";

gsap.registerPlugin(Flip, ScrollTrigger);

function BudgetIcon({ status }: { status: "within" | "over" | "unset" }) {
  if (status === "over") return <AlertTriangle className="h-3 w-3" aria-hidden="true" />;
  if (status === "within") return <CheckCircle2 className="h-3 w-3" aria-hidden="true" />;
  return <Info className="h-3 w-3" aria-hidden="true" />;
}

export function TripsPageClient() {
  const router = useRouter();
  const { user, loading: authLoading, configured } = useAuth();
  const [trips, setTrips] = useState<SavedTrip[]>([]);
  const [drafts, setDrafts] = useState<PackageDraft[]>([]);
  const [draftDeleteTarget, setDraftDeleteTarget] = useState<PackageDraft | null>(null);
  const [loading, setLoading] = useState(true);
  // `loaded` is the difference between "we have never fetched" and "we fetched
  // and there are no trips". Only the second one may show the empty state.
  const [loaded, setLoaded] = useState(false);
  const [oldTripCount, setOldTripCount] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<SavedTrip | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const flipState = useRef<Flip.FlipState | null>(null);
  const refreshTimer = useRef<number | null>(null);

  function captureFlip() {
    const grid = gridRef.current;
    if (!grid) return;
    flipState.current = Flip.getState(grid.querySelectorAll("[data-flip-id]"));
  }

  useLayoutEffect(() => {
    if (!flipState.current) return;
    const state = flipState.current;
    flipState.current = null;
    // NOTE: no `absolute: true` here. GSAP sets position:absolute on the
    // remaining cards for the flip, which collapses the grid to zero height
    // for a frame — the footer and the "no trips" area jump up, then snap
    // back. A plain transform flip keeps the layout height stable.
    const animation = Flip.from(state, {
      duration: 0.35,
      ease: "expo.out",
      onComplete: () => {
        gsap.set("[data-flip-id]", { clearProps: "transform,position,width,height" });
      },
    });
    return () => {
      animation.kill();
    };
  }, [trips]);

  // The list height changes when a card is removed. ScrollTrigger-heavy pages
  // recalculate once, quietly, instead of on every mutation.
  useEffect(() => {
    if (refreshTimer.current) window.clearTimeout(refreshTimer.current);
    refreshTimer.current = window.setTimeout(() => {
      ScrollTrigger.refresh();
    }, 180);
    return () => {
      if (refreshTimer.current) window.clearTimeout(refreshTimer.current);
    };
  }, [trips]);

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

    // `quiet` keeps the current cards on screen while we re-read the list in
    // the background. It is used after delete so the page never falls back to
    // the skeleton.
    const load = (quiet = false) => {
      if (!quiet) setLoading(true);
      listTrips()
        .then((next) => {
          if (!active) return;
          captureFlip();
          setTrips(next);
          setLoading(false);
          setLoaded(true);
        })
        .catch((caught) => {
          if (!active) return;
          setError(errorMessage(caught));
          setLoading(false);
          setLoaded(true);
        });

      listDrafts()
        .then((next) => {
          if (!active) return;
          setDrafts(next);
        })
        .catch(() => {
          if (!active) return;
          setDrafts([]);
        });
    };

    load();
    const onChanged = () => load(true);
    window.addEventListener("wanderwise:trips-changed", onChanged);
    return () => {
      active = false;
      window.removeEventListener("wanderwise:trips-changed", onChanged);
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
    captureFlip();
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
      captureFlip();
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
    // Keep the exact position so a rollback puts the card back where it was.
    const index = trips.findIndex((trip) => trip.id === target.id);
    captureFlip();
    setTrips((current) => removeTripLocally(current, target.id));
    setDeleteTarget(null);
    setError("");
    setNotice("");

    try {
      await deleteTrip(target.id);
      setNotice("Trip deleted.");
    } catch (caught) {
      // Roll back only the removed card, not the whole list. The background
      // refetch may have changed other cards in the meantime.
      captureFlip();
      setTrips((current) => restoreTripLocally(current, target, index));
      setError(errorMessage(caught));
    }
  }

  function continueDraft(draft: PackageDraft) {
    const pkg = getPackage(draft.presetId);
    if (!pkg) {
      setError("This saved idea's package is no longer available.");
      return;
    }
    router.push(presetPlannerHref(pkg, draft.config));
  }

  async function confirmDeleteDraft() {
    if (!draftDeleteTarget) return;
    const target = draftDeleteTarget;
    setDrafts((current) => current.filter((draft) => draft.id !== target.id));
    setDraftDeleteTarget(null);
    setError("");
    setNotice("");
    try {
      await deleteDraft(target.id);
      setNotice("Saved idea deleted.");
    } catch (caught) {
      setDrafts((current) => [target, ...current]);
      setError(errorMessage(caught));
    }
  }

  // Only show the "checking your session" skeleton on a real first load.
  // Returning users keep the last known state instead of flashing a skeleton.
  if (shouldShowAuthSkeleton(authLoading, loaded)) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6" aria-busy="true">
        <div className="glass h-32 p-5" aria-label="Checking your session">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="mt-3 h-6 w-56" />
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="glass h-56 p-5">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="mt-3 h-6 w-44" />
              <Skeleton className="mt-4 h-20 rounded-xl" />
            </div>
          ))}
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <div className="glass relative overflow-hidden p-8 text-center sm:p-10">
          <div className="pointer-events-none absolute -right-8 -top-6 w-36 rotate-6 opacity-20">
            <Suitcase className="h-auto w-full" />
          </div>
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full border-2 border-ink bg-sun text-ink">
            <LockKeyhole className="h-7 w-7" aria-hidden="true" />
          </span>
          <h1 className="display display-h2 mt-5 text-ink">You&apos;re not signed in</h1>
          <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-muted">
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
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" strokeWidth={3} aria-hidden="true" />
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
          <p className="eyebrow">Your library</p>
          <h1 className="display display-h2 mt-3 text-ink">My Trips</h1>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted">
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

      {drafts.length ? (
        <section aria-labelledby="saved-ideas" className="mb-6">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="eyebrow">Package ideas</p>
              <h2 id="saved-ideas" className="display mt-1 text-2xl leading-none text-ink">
                Saved ideas
              </h2>
            </div>
            <p className="text-[10px] text-muted">Indicative totals, not bookings.</p>
          </div>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {drafts.map((draft) => {
              const pkg = getPackage(draft.presetId);
              const priced = pkg ? priceForConfig(pkg, draft.config) : null;
              return (
                <article key={draft.id} className="glass p-4">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-accent">
                    {pkg?.scope === "domestic" ? "In India" : "Abroad"} · Indicative
                  </p>
                  <h3 className="display mt-1 truncate text-xl leading-none text-ink">
                    {draft.title}
                  </h3>
                  <p className="mt-1 text-[11px] text-muted">
                    {draft.config.days} days · {draft.config.travellers} traveller
                    {draft.config.travellers === 1 ? "" : "s"} ·{" "}
                    <span className="capitalize">{draft.config.style}</span>
                    {draft.config.month ? ` · ${draft.config.month}` : ""}
                  </p>
                  <p className="mt-2 text-sm font-bold text-ink">
                    {priced ? `${formatInrAmount(priced.total)} total` : "Total unavailable"}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => continueDraft(draft)}
                      className="btn-primary px-3 py-2 text-[11px]"
                    >
                      Continue
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraftDeleteTarget(draft)}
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
        </section>
      ) : null}

      {loading && !loaded ? (
        <div className="grid gap-3 md:grid-cols-2" aria-label="Loading saved trips">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="glass h-64 p-5">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="mt-3 h-6 w-44" />
              <Skeleton className="mt-4 h-20" />
              <Skeleton className="mt-4 h-8 w-32" />
            </div>
          ))}
        </div>
      ) : shouldShowEmptyState(loaded, trips) && drafts.length === 0 ? (
        <div className="glass relative overflow-hidden p-10 text-center">
          <div className="pointer-events-none absolute -left-8 bottom-2 w-32 -rotate-6 opacity-20">
            <CompassIllustration className="h-auto w-full" />
          </div>
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full border-2 border-ink bg-sun text-ink">
            <Bookmark className="h-7 w-7" aria-hidden="true" />
          </span>
          <h2 className="display display-h2 mt-5 text-ink">No saved trips yet. Plan one!</h2>
          <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-muted">
            Generate a plan and save it with one click. Your trips stay in your account and open on
            any device.
          </p>
          <Link href="/planner" className="btn-primary mt-6 text-xs">
            Start planning
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <div ref={gridRef} className="grid gap-3 md:grid-cols-2">
          {trips.map((trip) => {
            const budget = trip.plan.budget;
            const budgetStatus =
              budget.status === "over" ? "over" : budget.status === "within" ? "within" : "unset";
            return (
              <article
                key={trip.id}
                data-flip-id={trip.id}
                className="glass luggage-tag tilt-hover flex flex-col p-5 pl-12"
              >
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
                      <h2 className="display mt-1 truncate text-xl leading-none text-ink">
                        {trip.title}
                      </h2>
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
                  <div className="rounded-xl border border-ink/15 bg-paper p-2.5">
                    <p className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wide text-muted">
                      <CalendarDays className="h-3 w-3" aria-hidden="true" />
                      Dates
                    </p>
                    <p className="mt-0.5 text-[11px] font-semibold text-ink">
                      {formatDateRange(trip.plan.facts.startDate, trip.plan.facts.endDate)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-ink/15 bg-paper p-2.5">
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
                      ? "border-2 border-warning/40 bg-warning-soft text-warning"
                      : budgetStatus === "within"
                        ? "border-2 border-success/40 bg-success-soft text-success"
                        : "border border-ink/20 bg-paper text-muted",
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

      <Modal
        open={Boolean(draftDeleteTarget)}
        onClose={() => setDraftDeleteTarget(null)}
        title="Delete this saved idea?"
        description="This cannot be undone."
      >
        <p className="text-sm leading-relaxed text-ink">
          <span className="font-semibold">{draftDeleteTarget?.title}</span> will be removed from
          your saved ideas.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setDraftDeleteTarget(null)} className="btn-secondary text-xs">
            Cancel
          </button>
          <button type="button" onClick={() => void confirmDeleteDraft()} className="btn-primary text-xs">
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Delete idea
          </button>
        </div>
      </Modal>
    </main>
  );
}
