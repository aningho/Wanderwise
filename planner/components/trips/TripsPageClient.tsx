"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bookmark,
  CalendarDays,
  Copy,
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
  listTrips,
  renameTrip,
  type SavedTrip,
} from "@/lib/storage";
import { cn } from "@/lib/utils";

export function TripsPageClient() {
  const [trips, setTrips] = useState<SavedTrip[]>(() => listTrips());
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  function refresh() {
    setTrips(listTrips());
  }

  function startRename(trip: SavedTrip) {
    setRenamingId(trip.id);
    setRenameValue(trip.title);
    setConfirmingId(null);
  }

  function saveRename() {
    if (!renamingId) return;
    renameTrip(renamingId, renameValue);
    setRenamingId(null);
    refresh();
  }

  function duplicate(id: string) {
    duplicateTrip(id);
    refresh();
  }

  function remove(id: string) {
    deleteTrip(id);
    setConfirmingId(null);
    refresh();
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
            Saved in this browser only. Open a plan to edit it, rename it, duplicate it or start
            again.
          </p>
        </div>
        <Link href="/#planner" className="btn-primary text-xs">
          <Plus className="h-4 w-4" aria-hidden="true" />
          Plan a new trip
        </Link>
      </div>

      {!trips.length ? (
        <div className="glass p-10 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-accent-soft text-accent">
            <Bookmark className="h-7 w-7" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-2xl font-extrabold text-ink">No saved trips yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
            Generate a plan and it will appear here automatically. You can also save a plan from
            its result page.
          </p>
          <Link href="/#planner" className="btn-primary mt-5 text-xs">
            Start planning
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {trips.map((trip) => {
            const budget = trip.plan.budget;
            const budgetText = budgetStatusLabel(budget);
            return (
              <article key={trip.id} className="glass flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-accent">
                      {trip.plan.destination.region}
                      {trip.plan.destination.country &&
                      trip.plan.destination.country !== trip.plan.destination.region
                        ? `, ${trip.plan.destination.country}`
                        : ""}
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
                              saveRename();
                            }
                            if (event.key === "Escape") setRenamingId(null);
                          }}
                        />
                        <button
                          type="button"
                          onClick={saveRename}
                          aria-label="Save trip name"
                          className="grid h-8 w-8 place-items-center rounded-lg bg-accent text-white"
                        >
                          <Save className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingId(null)}
                          aria-label="Cancel rename"
                          className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-white/60 dark:hover:bg-white/10"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <h2 className="mt-0.5 truncate text-lg font-extrabold text-ink">{trip.title}</h2>
                    )}
                    <p className="mt-1 text-[11px] text-muted">
                      Updated {formatDate(trip.updatedAt.slice(0, 10))}
                    </p>
                  </div>
                  {trip.mock ? (
                    <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[9px] font-semibold text-amber-800 dark:bg-amber-400/15 dark:text-amber-200">
                      sample
                    </span>
                  ) : null}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-white/45 p-2.5 dark:bg-white/[0.05]">
                    <p className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wide text-muted">
                      <CalendarDays className="h-3 w-3" aria-hidden="true" />
                      Dates
                    </p>
                    <p className="mt-0.5 text-[11px] font-semibold text-ink">
                      {formatDateRange(trip.plan.facts.startDate, trip.plan.facts.endDate)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/45 p-2.5 dark:bg-white/[0.05]">
                    <p className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wide text-muted">
                      <Users className="h-3 w-3" aria-hidden="true" />
                      Travellers
                    </p>
                    <p className="mt-0.5 text-[11px] font-semibold text-ink">
                      {trip.plan.facts.travellers} · {trip.plan.facts.days} days
                    </p>
                  </div>
                </div>

                <p
                  className={cn(
                    "mt-2 inline-flex w-fit rounded-full px-2 py-0.5 text-[9px] font-semibold",
                    budget.status === "over"
                      ? "bg-rose-100 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300"
                      : budget.status === "within"
                        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300"
                        : "bg-white/60 text-muted dark:bg-white/10",
                  )}
                >
                  {budgetText} · {formatINR(budget.totalGroup.amount)} group estimate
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
                    onClick={() => duplicate(trip.id)}
                    className="btn-secondary px-2.5 py-2 text-[11px]"
                  >
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    Duplicate
                  </button>

                  {confirmingId === trip.id ? (
                    <span className="inline-flex items-center gap-1 rounded-xl border border-rose-300/60 bg-rose-50/70 p-1 dark:border-rose-400/20 dark:bg-rose-400/10">
                      <span className="px-1 text-[10px] font-semibold text-rose-800 dark:text-rose-200">
                        Delete?
                      </span>
                      <button
                        type="button"
                        onClick={() => remove(trip.id)}
                        className="rounded-lg bg-rose-600 px-2 py-1 text-[10px] font-bold text-white"
                      >
                        Yes
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingId(null)}
                        className="rounded-lg px-2 py-1 text-[10px] font-semibold text-rose-700 dark:text-rose-200"
                      >
                        No
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmingId(trip.id);
                        setRenamingId(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-[11px] font-semibold text-muted transition hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-400/10 dark:hover:text-rose-300"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      Delete
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <p className="mt-6 text-center text-[10px] leading-relaxed text-muted">
        Trips are stored with localStorage. Clearing this site&apos;s data, using private
        browsing, or switching browsers will remove them.
      </p>
    </main>
  );
}
