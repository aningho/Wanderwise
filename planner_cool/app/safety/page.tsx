"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BookOpenCheck,
  HeartPulse,
  Loader2,
  MapPin,
  Phone,
  ShieldCheck,
  TriangleAlert,
  Wind,
  X,
} from "lucide-react";

import { runSafety } from "@/lib/client/api";
import { formatDate, formatDateRange, formatDateTime } from "@/lib/dates";
import { errorMessage } from "@/lib/utils";
import type { SafetyResponse } from "@/lib/client/api";
import { SourceList } from "@/components/plan/PlanSection";
import { TextInput } from "@/components/ui/FormControls";

const emergencyNumbers = [
  { label: "All emergencies", number: "112", note: "Police, fire and ambulance" },
  { label: "Ambulance", number: "108", note: "Emergency medical response" },
  { label: "Police", number: "100", note: "Local police control room" },
  { label: "Fire", number: "101", note: "Fire and rescue" },
];

const advisorySteps = [
  {
    title: "Check the source and date",
    text: "A three-year-old advisory may no longer apply. Prefer your government's travel advice and the destination's official tourism or police pages.",
  },
  {
    title: "Separate weather from safety",
    text: "A rainy forecast is not automatically dangerous. Look for official warnings about flooding, landslides, cyclones or extreme heat.",
  },
  {
    title: "Check local rules",
    text: "Alcohol, photography, dress codes and permits can change by state or site. Ask locally if you are unsure.",
  },
  {
    title: "Keep a plan B",
    text: "Save offline maps, emergency numbers and your accommodation address. Share your itinerary with someone at home.",
  },
];

export default function SafetyPage() {
  const [destination, setDestination] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [response, setResponse] = useState<SafetyResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const controllerRef = useRef<AbortController | null>(null);

  async function lookup(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!destination.trim() || loading) {
      if (!destination.trim()) setError("Add a destination to look up.");
      return;
    }

    setLoading(true);
    setError("");
    setResponse(null);
    const controller = new AbortController();
    controllerRef.current = controller;

    try {
      const result = await runSafety(
        destination.trim(),
        startDate || undefined,
        endDate || undefined,
        controller.signal,
      );
      setResponse(result);
    } catch (caught) {
      if (controller.signal.aborted) setError("Lookup cancelled.");
      else setError(errorMessage(caught));
    } finally {
      setLoading(false);
      controllerRef.current = null;
    }
  }

  function cancel() {
    controllerRef.current?.abort();
    setLoading(false);
  }

  const dateWarning =
    startDate && endDate && endDate < startDate
      ? "Your end date is before the start date — the lookup still works, but please check your dates."
      : "";

  const report = response?.report;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <header className="glass p-5 sm:p-6">
        {/* Emergency numbers are intentionally first, with no entrance animation. */}
        <section aria-label="Emergency numbers in India">
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-danger">
            <Phone className="h-3.5 w-3.5" aria-hidden="true" />
            Emergency in India
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {emergencyNumbers.map((item) => (
              <a
                key={item.number}
                href={`tel:${item.number}`}
                className="flex min-h-[88px] items-center gap-3 rounded-2xl border-2 border-ink bg-paper p-3.5 transition hover:bg-sun"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 border-ink bg-coral text-ink">
                  <Phone className="h-4 w-4" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-[10px] font-bold uppercase tracking-wide text-muted">
                    {item.label}
                  </span>
                  <span className="display block text-[clamp(2rem,4vw,2.8rem)] leading-none text-ink">
                    {item.number}
                  </span>
                  <span className="block text-[10px] text-muted">{item.note}</span>
                </span>
              </a>
            ))}
          </div>
        </section>

        <div className="mt-7 border-t-2 border-ink/15 pt-6">
          <p className="eyebrow flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Safety first
          </p>
          <h1 className="display display-h2 mt-3 text-ink">Travel smart, not scared</h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
            Emergency numbers, a practical way to read advisories, and a destination lookup that
            uses Tavily live search when the Gemini and Tavily keys are configured.
          </p>
        </div>
      </header>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
        <section className="glass p-5" aria-labelledby="lookup-heading">
          <h2 id="lookup-heading" className="flex items-center gap-2 text-lg font-extrabold text-ink">
            <MapPin className="h-4 w-4 text-ember" aria-hidden="true" />
            Destination safety lookup
          </h2>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            We&apos;ll search for current weather, advisories, health notes and local laws. Always
            check official government advice as well.
          </p>

          <form onSubmit={lookup} className="mt-4 space-y-3">
            <TextInput
              label="Destination"
              icon={MapPin}
              placeholder="e.g. Munnar, Kerala"
              value={destination}
              onValueChange={setDestination}
              maxLength={120}
            />
            <div className="grid grid-cols-2 gap-2">
              <TextInput
                label="Start date (optional)"
                type="date"
                value={startDate}
                onValueChange={setStartDate}
              />
              <TextInput
                label="End date (optional)"
                type="date"
                value={endDate}
                onValueChange={setEndDate}
              />
            </div>
            {dateWarning ? (
              <p role="status" className="rounded-xl border-2 border-warning/40 bg-warning-soft p-2.5 text-[10px] leading-relaxed text-warning">
                {dateWarning}
              </p>
            ) : null}
            <div className="flex items-center gap-2">
              <button type="submit" disabled={loading} className="btn-primary text-xs">
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                )}
                {loading ? "Checking…" : "Check safety"}
              </button>
              {loading ? (
                <button type="button" onClick={cancel} className="btn-secondary text-xs">
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Cancel
                </button>
              ) : null}
            </div>
          </form>

          {error ? (
            <p role="alert" className="mt-3 rounded-xl border-2 border-danger/30 bg-danger-soft p-2.5 text-[11px] leading-relaxed text-danger">
              {error}
            </p>
          ) : null}

          <p className="mt-4 rounded-xl border border-ink/15 bg-paper p-2.5 text-[10px] leading-relaxed text-muted">
            Safety information is guidance, not a guarantee. In an emergency, call the local
            emergency number immediately.
          </p>
        </section>

        <section className="glass p-5" aria-labelledby="advisory-heading">
          <h2 id="advisory-heading" className="flex items-center gap-2 text-lg font-extrabold text-ink">
            <BookOpenCheck className="h-4 w-4 text-ember" aria-hidden="true" />
            How to read a travel advisory
          </h2>
          <ol className="mt-4 space-y-4">
            {advisorySteps.map((step, index) => (
              <li key={step.title} className="flex gap-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 border-ink bg-sun text-[10px] font-bold text-ink">
                  {index + 1}
                </span>
                <div>
                  <p className="text-xs font-bold text-ink">{step.title}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {report ? (
        <section className="glass mt-4 p-5" aria-labelledby="report-heading">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="report-heading" className="display text-3xl leading-none text-ink sm:text-4xl">
                {report.destination}
              </h2>
              <p className="mt-2 text-[11px] text-muted">
                {formatDateRange(startDate || null, endDate || null)} · Checked{" "}
                {formatDateTime(response.generatedAt)}
              </p>
            </div>
            {response.mock ? (
              <span className="rounded-full border border-ink/30 bg-paper px-2 py-0.5 text-[10px] font-semibold text-ink">
                Sample data · mock mode
              </span>
            ) : null}
          </div>

          <p className="mt-4 rounded-2xl border-2 border-ink bg-sun/30 p-3 text-xs leading-relaxed text-ink">
            {report.overview}
          </p>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {[
              { title: "Current weather", items: report.currentWeather, icon: Wind },
              { title: "Advisories", items: report.advisories, icon: TriangleAlert },
              { title: "Health", items: report.health, icon: HeartPulse },
              { title: "Local laws & culture", items: report.localLaws, icon: AlertTriangle },
            ].map(({ title, items, icon: Icon }) => (
              <div key={title} className="rounded-2xl border border-ink/15 bg-paper/60 p-3">
                <h3 className="flex items-center gap-1.5 text-xs font-bold text-ink">
                  <Icon className="h-3.5 w-3.5 text-ember" aria-hidden="true" />
                  {title}
                </h3>
                <ul className="mt-1.5 space-y-1.5">
                  {items.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-[11px] leading-relaxed text-muted">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-ember/70" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-ink/15 bg-paper p-3">
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-ink">
                <Phone className="h-3.5 w-3.5 text-ember" aria-hidden="true" />
                Emergency numbers
              </h3>
              <div className="mt-2 grid gap-1.5">
                {report.emergencyNumbers.map((item) => (
                  <p key={`${item.label}-${item.number}`} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-muted">{item.label}</span>
                    <a
                      href={`tel:${item.number}`}
                      className="rounded-full border border-ink bg-sun px-2 py-0.5 font-bold text-ink underline-offset-4 hover:underline"
                    >
                      {item.number}
                    </a>
                  </p>
                ))}
              </div>
            </div>
            <div className="rounded-2xl border border-ink/15 bg-paper p-3">
              <h3 className="text-xs font-bold text-ink">Last updated</h3>
              <p className="mt-1 text-[11px] text-muted">{formatDate(report.lastUpdated)}</p>
              <div className="mt-2">
                <SourceList sources={report.sources} />
              </div>
            </div>
          </div>

          <p className="mt-3 text-[10px] leading-relaxed text-muted">
            Confirm all safety details with official local sources before travelling. This lookup
            can miss recent changes.{" "}
            <Link href="/planner" className="link-accent">
              Build a safety-aware trip plan
            </Link>
            .
          </p>
        </section>
      ) : null}
    </main>
  );
}
