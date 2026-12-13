"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Car,
  Check,
  Compass,
  MapPin,
  Plane,
  Search,
  Sparkles,
  TriangleAlert,
} from "lucide-react";

import { runExplore } from "@/lib/client/api";
import { GENERATION_STEPS } from "@/lib/constants";
import { formatInrAmount } from "@/lib/currency/rates";
import { formatDateTime } from "@/lib/dates";
import type { ExploreIdea, ExploreResponse, ExploreScope } from "@/lib/explore/types";
import { popularPackages } from "@/lib/explore/popular";
import {
  readExploreFrom,
  readExploreScope,
  writeExploreFrom,
  writeExploreScope,
} from "@/lib/explore/preferences";
import { getPackage } from "@/lib/presets/packages";
import { usePlannerStore } from "@/store/planner";
import { errorMessage } from "@/lib/utils";
import { GenerationOverlay } from "@/components/planner/GenerationOverlay";
import { PackageGrid } from "@/components/presets/PackageGrid";
import { TextInput } from "@/components/ui/FormControls";
import { Sticker } from "@/components/motion/Sticker";
import { Compass as CompassIllustration } from "@/components/illustrations/Compass";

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

const rotations = ["-4deg", "3deg", "-2deg", "4deg", "-3deg"];

const SCOPE_OPTIONS: { value: ExploreScope; label: string }[] = [
  { value: "mix", label: "Mix" },
  { value: "india", label: "In India" },
  { value: "abroad", label: "Abroad" },
];

const noopSubscribe = () => () => undefined;

function plannerHref(idea: ExploreIdea, from: string): string {
  const params = new URLSearchParams({ to: idea.city });
  if (from.trim()) params.set("from", from.trim());
  return `/planner?${params.toString()}`;
}

function IdeaCard({ idea, from }: { idea: ExploreIdea; from: string }) {
  const pkg = idea.packageId ? getPackage(idea.packageId) : null;
  const domestic = idea.scope === "domestic";

  return (
    <article className="glass flex h-full flex-col p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-accent">
            <MapPin className="h-3 w-3" aria-hidden="true" />
            {idea.country}
          </p>
          <h3 className="display mt-1 truncate text-2xl leading-none text-ink">{idea.city}</h3>
        </div>
        <span className="sticker sticker-paper shrink-0 text-[9px] uppercase">
          {domestic ? "In India" : "Abroad"}
        </span>
      </div>

      <p className="mt-2 text-[11px] leading-relaxed text-muted">{idea.whyItFits}</p>

      <div className="mt-2 flex flex-wrap gap-1.5">
        <span className="chip pointer-events-none text-[10px]">{idea.idealDays} days</span>
        <span className="chip pointer-events-none text-[10px]">{idea.bestMonths}</span>
        {idea.travel ? (
          <span className="chip pointer-events-none inline-flex items-center gap-1 text-[10px]">
            {idea.travel.mode === "air" ? (
              <Plane className="h-3 w-3" aria-hidden="true" />
            ) : (
              <Car className="h-3 w-3" aria-hidden="true" />
            )}
            {idea.travel.label}
            <span className="text-[8px] font-bold uppercase text-ember">Estimate</span>
          </span>
        ) : null}
      </div>

      <ul className="mt-3 space-y-1.5">
        {idea.highlights.slice(0, 2).map((highlight) => (
          <li key={highlight} className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
            <Check className="mt-0.5 h-3 w-3 shrink-0 text-ember" aria-hidden="true" />
            {highlight}
          </li>
        ))}
      </ul>

      <p className="mt-2 flex items-start gap-1.5 text-[10px] leading-relaxed text-ember">
        <Sparkles className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
        <span>
          <span className="font-bold">Lesser-known pick:</span> {idea.lesserKnownPick}
        </span>
      </p>

      <div className="mt-auto pt-3">
        {pkg ? (
          <p className="mb-2 flex flex-wrap items-center gap-1 text-[10px] text-muted">
            <span className="chip pointer-events-none text-[10px]">
              From {formatInrAmount(pkg.startingBudgetInr)} per person
            </span>
            <span className="rounded-full border border-ink/25 bg-paper px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide">
              Indicative
            </span>
          </p>
        ) : null}
        <Link href={plannerHref(idea, from)} className="btn-primary w-full text-xs">
          Plan this trip
        </Link>
      </div>
    </article>
  );
}

export default function ExplorePage() {
  const plannerFrom = usePlannerStore((state) => state.request.from ?? "");
  const storedFrom = useSyncExternalStore(noopSubscribe, readExploreFrom, () => "");
  const storedScope = useSyncExternalStore(
    noopSubscribe,
    readExploreScope,
    () => "mix" as ExploreScope,
  );

  const [typedFrom, setTypedFrom] = useState<string | null>(null);
  const [scopeChoice, setScopeChoice] = useState<ExploreScope | null>(null);
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<ExploreResponse | null>(null);
  const [searchedQuery, setSearchedQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const controllerRef = useRef<AbortController | null>(null);

  const from = typedFrom ?? (plannerFrom || storedFrom);
  const scope = scopeChoice ?? storedScope;

  function handleFrom(value: string) {
    setTypedFrom(value);
    writeExploreFrom(value);
  }

  async function search(rawQuery: string, scopeOverride?: ExploreScope) {
    const clean = rawQuery.trim();
    if (!clean || loading) return;
    const activeScope = scopeOverride ?? scope;

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setLoading(true);
    setError("");
    setResult(null);
    setSearchedQuery(clean);

    try {
      const response = await runExplore(
        {
          q: clean,
          ...(from.trim() ? { from: from.trim() } : {}),
          scope: activeScope,
        },
        controller.signal,
      );
      setResult(response);
      writeExploreFrom(from);
    } catch (caught) {
      if (controller.signal.aborted) setError("Search cancelled.");
      else setError(errorMessage(caught));
    } finally {
      setLoading(false);
      controllerRef.current = null;
    }
  }

  function chooseScope(next: ExploreScope) {
    setScopeChoice(next);
    writeExploreScope(next);
    if (searchedQuery && !loading) void search(searchedQuery, next);
  }

  function cancel() {
    controllerRef.current?.abort();
    setLoading(false);
  }

  const popular = popularPackages(scope);

  return (
    <main className="section-shell py-8 sm:py-10">
      <GenerationOverlay open={loading} onCancel={cancel} steps={steps} />

      <header className="glass relative overflow-hidden p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-4 -top-6 hidden w-28 rotate-6 opacity-40 sm:block">
          <CompassIllustration className="h-auto w-full" />
        </div>
        <span className="eyebrow flex w-fit items-center gap-1.5">
          <Compass className="h-4 w-4" aria-hidden="true" />
          Explore by interest
        </span>
        <h1 className="display display-h2 mt-4 max-w-3xl text-ink">
          Follow a curiosity, not a top-10 list
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
          Search for something specific — old libraries, scuba, street food, railway history —
          and we&apos;ll suggest four places worth considering. No destination required.
        </p>

        <form
          className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-end"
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
            className="flex-1 [&_input]:h-14 [&_input]:rounded-full [&_input]:border-2 [&_input]:border-ink [&_input]:bg-card [&_input]:pl-11 [&_input]:pr-5 [&_input]:text-base [&_input]:shadow-[4px_4px_0_var(--ink)]"
          />
          <TextInput
            label="Starting from"
            icon={MapPin}
            placeholder="Your city, e.g. Mumbai"
            value={from}
            onValueChange={handleFrom}
            maxLength={120}
            className="sm:w-56 [&_input]:h-14 [&_input]:rounded-full [&_input]:border-2 [&_input]:border-ink [&_input]:bg-card [&_input]:pl-11 [&_input]:pr-5 [&_input]:text-base [&_input]:shadow-[4px_4px_0_var(--ink)]"
          />
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="btn-primary h-14 shrink-0 px-6 text-sm"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            Find places
          </button>
        </form>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="group"
            aria-label="Explore scope"
            className="flex w-full gap-1 rounded-full border-2 border-ink bg-paper p-1 sm:w-auto"
          >
            {SCOPE_OPTIONS.map((option) => {
              const active = scope === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => chooseScope(option.value)}
                  className={`min-h-[40px] flex-1 rounded-full px-3 py-2 text-xs font-bold transition sm:flex-none ${
                    active
                      ? "border-2 border-ink bg-sun text-ink shadow-[2px_2px_0_var(--ink)]"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
              Try:
            </span>
            {INSPIRATION.map((idea, index) => (
              <button
                key={idea}
                type="button"
                onClick={() => {
                  setQuery(idea);
                  void search(idea);
                }}
                className="sticker min-h-[44px] cursor-pointer text-[10px] transition hover:-translate-y-0.5 hover:bg-coral"
                style={{ "--sticker-rotate": rotations[index % rotations.length] } as React.CSSProperties}
              >
                {idea}
              </button>
            ))}
          </div>
        </div>
      </header>

      {error ? (
        <div
          role="alert"
          className="status-danger mt-4 flex items-start gap-2 rounded-2xl p-3 text-xs leading-relaxed"
        >
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {error}
        </div>
      ) : null}

      <section aria-labelledby="popular-trips" className="mt-8">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="eyebrow">Start with a proven route</p>
            <h2 id="popular-trips" className="display mt-1 text-2xl leading-none text-ink sm:text-3xl">
              Popular trips
            </h2>
          </div>
          <p className="text-[10px] text-muted">
            Indicative starting budgets, not live prices.
          </p>
        </div>
        <PackageGrid packages={popular} className="mt-4 lg:grid-cols-4" />
      </section>

      {searchedQuery ? (
        <section aria-labelledby="interest-ideas" className="mt-8">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 id="interest-ideas" className="display text-2xl leading-none text-ink sm:text-3xl">
                Ideas for “{searchedQuery}”
              </h2>
              <p className="mt-1 text-[11px] text-muted">
                {result ? `Generated ${formatDateTime(result.generatedAt)}` : "Searching…"}
                {result?.cached ? " · cached" : ""}
                {result?.source === "packages" ? " · package ideas while AI is unavailable" : ""}
              </p>
            </div>
            <Link href="/planner" className="btn-secondary text-xs">
              Build a full trip
            </Link>
          </div>

          {result?.ideas.length ? (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-live="polite">
              {result.ideas.map((idea, index) => (
                <div
                  key={`${idea.city}-${idea.country}`}
                  className="h-full motion-safe:animate-rise"
                  style={{ animationDelay: `${index * 90}ms` }}
                >
                  <IdeaCard idea={idea} from={from} />
                </div>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {!searchedQuery && !loading ? (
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
          ].map((card, index) => (
            <div
              key={card.title}
              className="glass-soft p-4 motion-safe:animate-rise"
              style={{ animationDelay: `${index * 90}ms` }}
            >
              <Sticker rotate={index === 1 ? 3 : -3} tone="sky" className="text-[9px]">
                Curiosity {index + 1}
              </Sticker>
              <h2 className="mt-2 text-sm font-bold text-ink">{card.title}</h2>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">{card.text}</p>
            </div>
          ))}
        </div>
      ) : null}
    </main>
  );
}
