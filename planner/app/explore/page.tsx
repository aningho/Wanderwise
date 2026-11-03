"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Compass, Search, Sparkles, TriangleAlert } from "lucide-react";

import { runDiscover } from "@/lib/client/api";
import { GENERATION_STEPS } from "@/lib/constants";
import { formatDateTime } from "@/lib/dates";
import { errorMessage } from "@/lib/utils";
import type { DiscoverResult } from "@/lib/schemas/plan";
import type { TripRequest } from "@/lib/schemas/tripRequest";
import { DestinationCard } from "@/components/discover/DestinationCard";
import { GenerationOverlay } from "@/components/planner/GenerationOverlay";
import { SourceList } from "@/components/plan/PlanSection";
import { TextInput } from "@/components/ui/FormControls";

const INSPIRATION = [
  "old libraries",
  "scuba diving",
  "street food",
  "railway history",
  "birdwatching",
];

const steps = [
  GENERATION_STEPS[0],
  GENERATION_STEPS[1],
  GENERATION_STEPS[2],
  "Comparing fit",
];

export default function ExplorePage() {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<DiscoverResult | null>(null);
  const [searchedQuery, setSearchedQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const controllerRef = useRef<AbortController | null>(null);

  async function search(rawQuery: string) {
    const clean = rawQuery.trim();
    if (!clean || loading) return;

    setLoading(true);
    setError("");
    setResult(null);
    setSearchedQuery(clean);
    const controller = new AbortController();
    controllerRef.current = controller;

    try {
      const request: TripRequest = {
        mode: "discover",
        specialInterests: clean.slice(0, 500),
        uniqueTrip: clean.slice(0, 500),
      };
      const response = await runDiscover(request, {
        seed: Date.now(),
        signal: controller.signal,
      });
      setResult(response);
    } catch (caught) {
      if (controller.signal.aborted) setError("Search cancelled.");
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

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <GenerationOverlay open={loading} onCancel={cancel} steps={steps} />

      <header className="glass p-6 sm:p-8">
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-accent">
          <Compass className="h-4 w-4" aria-hidden="true" />
          Explore by interest
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          Follow a curiosity, not a top-10 list
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
          Search for something specific — old libraries, scuba, street food, railway history —
          and we&apos;ll suggest three places worth considering. No destination required.
        </p>

        <form
          className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            void search(query);
          }}
        >
          <TextInput
            label="What are you curious about?"
            icon={Search}
            placeholder="e.g. old libraries, scuba diving, street food..."
            value={query}
            onValueChange={setQuery}
            maxLength={300}
            className="flex-1"
          />
          <button type="submit" disabled={loading || !query.trim()} className="btn-primary shrink-0 text-xs">
            <Search className="h-4 w-4" aria-hidden="true" />
            Find places
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">Try:</span>
          {INSPIRATION.map((idea) => (
            <button
              key={idea}
              type="button"
              onClick={() => {
                setQuery(idea);
                void search(idea);
              }}
              className="chip text-[10px]"
            >
              {idea}
            </button>
          ))}
        </div>
      </header>

      {error ? (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-2xl border border-rose-300/60 bg-rose-50/80 p-3 text-xs leading-relaxed text-rose-800 dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-200"
        >
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {error}
        </div>
      ) : null}

      {!result && !loading ? (
        <div className="mt-6 grid gap-3 md:grid-cols-3">
          {[
            {
              title: "Be specific",
              text: "“Brutalist architecture” is easier to match than “nice buildings”.",
            },
            {
              title: "Ask for a feeling",
              text: "“Quiet hill towns with good coffee” works too.",
            },
            {
              title: "Go from here",
              text: "When a place catches your eye, use the planner to build the full trip.",
            },
          ].map((card) => (
            <div key={card.title} className="glass-soft p-4">
              <Sparkles className="h-4 w-4 text-accent" aria-hidden="true" />
              <h2 className="mt-2 text-sm font-bold text-ink">{card.title}</h2>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">{card.text}</p>
            </div>
          ))}
        </div>
      ) : null}

      {result ? (
        <>
          <div className="mt-6 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-xl font-extrabold tracking-tight text-ink">
                Ideas for “{searchedQuery}”
              </h2>
              <p className="text-[11px] text-muted">
                Generated {formatDateTime(result.generatedAt)}
                {result.mock ? " · sample data in mock mode" : ""}
              </p>
            </div>
            <Link href="/#planner" className="btn-secondary text-xs">
              Build a full trip
            </Link>
          </div>

          {result.recommendations.length ? (
            <div className="mt-4 grid gap-4 lg:grid-cols-3" aria-live="polite">
              {result.recommendations.map((recommendation) => (
                <DestinationCard key={recommendation.name} recommendation={recommendation} />
              ))}
            </div>
          ) : (
            <div className="glass mt-4 p-6 text-center">
              <p className="text-sm font-semibold text-ink">No recommendations came back.</p>
              <p className="mt-1 text-xs text-muted">
                Try a broader interest, or use the planner with a budget and dates.
              </p>
            </div>
          )}

          <div className="glass mt-4 p-5">
            {result.assumptions.length ? (
              <>
                <h2 className="text-xs font-bold uppercase tracking-wide text-ink">What we assumed</h2>
                <ul className="mt-2 space-y-1">
                  {result.assumptions.map((assumption) => (
                    <li key={assumption} className="flex items-start gap-2 text-[11px] leading-relaxed text-muted">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-accent" />
                      {assumption}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            <h2 className="mt-4 text-xs font-bold uppercase tracking-wide text-ink">Sources</h2>
            <div className="mt-2"><SourceList sources={result.sources} /></div>
            <p className="mt-3 text-[10px] leading-relaxed text-muted">
              Ideas are planning guidance, not live availability. Check travel time, opening hours
              and prices before you commit.
            </p>
          </div>
        </>
      ) : null}
    </main>
  );
}
