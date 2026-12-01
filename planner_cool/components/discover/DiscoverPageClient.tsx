"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Compass,
  ExternalLink,
  RefreshCw,
  Sparkles,
  TriangleAlert,
} from "lucide-react";

import { GENERATION_STEPS } from "@/lib/constants";
import { runDiscover, runPlan } from "@/lib/client/api";
import { formatDateTime } from "@/lib/dates";
import { safeHttpUrl, sourceHost } from "@/lib/format";
import { saveDiscoveryHandoff, readDiscoveryHandoff, type DiscoveryHandoff } from "@/lib/storage";
import { saveTrip } from "@/lib/trips";
import type { Recommendation } from "@/lib/schemas/plan";
import { errorMessage } from "@/lib/utils";
import { DestinationCard } from "@/components/discover/DestinationCard";
import { GenerationOverlay } from "@/components/planner/GenerationOverlay";
import { Sticker } from "@/components/motion/Sticker";
import { Compass as CompassIllustration } from "@/components/illustrations/Compass";

const discoverySteps = [
  GENERATION_STEPS[0],
  GENERATION_STEPS[1],
  GENERATION_STEPS[2],
  "Comparing fit",
];

export function DiscoverPageClient() {
  const router = useRouter();
  const [handoff, setHandoff] = useState<DiscoveryHandoff | null>(() => readDiscoveryHandoff());
  const [loading, setLoading] = useState(false);
  const [loadingKind, setLoadingKind] = useState<"refresh" | "plan">("refresh");
  const [choosingName, setChoosingName] = useState<string | null>(null);
  const [error, setError] = useState("");
  const controllerRef = useRef<AbortController | null>(null);

  function cancel() {
    controllerRef.current?.abort();
    setControllerIdle();
  }

  function setControllerIdle() {
    setLoading(false);
    setChoosingName(null);
    controllerRef.current = null;
  }

  async function refresh() {
    if (!handoff) return;
    setLoadingKind("refresh");
    setLoading(true);
    setError("");
    const controller = new AbortController();
    controllerRef.current = controller;

    try {
      const result = await runDiscover(handoff.request, {
        seed: Date.now(),
        signal: controller.signal,
      });
      const next = { request: handoff.request, result };
      saveDiscoveryHandoff(next);
      setHandoff(next);
    } catch (caught) {
      if (controller.signal.aborted) setError("Search cancelled.");
      else setError(errorMessage(caught));
    } finally {
      setLoading(false);
      controllerRef.current = null;
    }
  }

  async function choose(recommendation: Recommendation) {
    if (!handoff || loading) return;
    setLoadingKind("plan");
    setLoading(true);
    setChoosingName(recommendation.name);
    setError("");
    const controller = new AbortController();
    controllerRef.current = controller;

    try {
      const response = await runPlan(
        handoff.request,
        {
          name: recommendation.name,
          region: recommendation.region,
          country: recommendation.country,
          pitch: recommendation.pitch,
        },
        handoff.request.budgetStyle,
        controller.signal,
      );
      await saveTrip({ plan: response.plan, request: handoff.request, mock: response.mock });
      router.push(`/plan/${response.plan.id}`);
    } catch (caught) {
      if (controller.signal.aborted) setError("Generation cancelled. Pick a place whenever you are ready.");
      else setError(errorMessage(caught));
    } finally {
      setLoading(false);
      setChoosingName(null);
      controllerRef.current = null;
    }
  }

  if (!handoff) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
        <div className="glass relative overflow-hidden p-8 text-center sm:p-12">
          <div className="pointer-events-none absolute -right-6 -top-8 w-32 rotate-12 opacity-30">
            <CompassIllustration className="h-auto w-full" />
          </div>
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full border-2 border-ink bg-sun text-ink">
            <Compass className="h-7 w-7" aria-hidden="true" />
          </span>
          <h1 className="display display-h2 mt-5 text-ink">No discoveries yet</h1>
          <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-muted">
            Use the planner on the home page and choose &ldquo;Discover Destinations&rdquo;, or
            run a trip search with no destination. We&apos;ll show three honest options here.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link href="/planner" className="btn-primary">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Open the planner
            </Link>
            <Link href="/explore" className="btn-secondary">
              <Compass className="h-4 w-4 text-ember" aria-hidden="true" />
              Explore by interest
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const { result, request } = handoff;

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <GenerationOverlay
        open={loading}
        onCancel={cancel}
        steps={loadingKind === "plan" ? GENERATION_STEPS : discoverySteps}
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link href="/planner" className="btn-secondary text-xs">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Edit preferences
        </Link>
        <button
          type="button"
          onClick={refresh}
          disabled={loading}
          className="btn-secondary text-xs"
        >
          <RefreshCw className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          Search again
        </button>
      </div>

      <header className="glass relative overflow-hidden p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-4 -top-8 hidden w-32 rotate-12 opacity-25 sm:block">
          <CompassIllustration className="h-auto w-full" />
        </div>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="eyebrow">Destination discovery</p>
            <h1 className="display display-h2 mt-3 max-w-3xl text-ink">
              Three places that fit you
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted">
              {request.from ? `Starting from ${request.from}. ` : "No starting city given. "}
              We compare cost, travel time, weather, interests and season — not just popularity.
            </p>
          </div>
          <div className="flex flex-col items-end gap-2 text-right text-[11px] text-muted">
            <Sticker rotate={4} tone="sun" decorative>
              Compared, not crowded
            </Sticker>
            <p>Generated {formatDateTime(result.generatedAt)}</p>
            {result.mock ? (
              <span className="inline-flex rounded-full border border-ink/30 bg-card px-2 py-0.5 text-[10px] font-semibold text-ink">
                Sample data · mock mode
              </span>
            ) : null}
          </div>
        </div>

        {result.assumptions.length ? (
          <div className="mt-4 rounded-2xl border-2 border-ink bg-sun/20 p-3">
            <p className="text-[10px] font-bold uppercase tracking-wide text-ink">
              What we assumed
            </p>
            <ul className="mt-1.5 space-y-1">
              {result.assumptions.map((assumption) => (
                <li key={assumption} className="flex items-start gap-2 text-[11px] leading-relaxed text-muted">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-ember" />
                  {assumption}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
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

      {result.recommendations.length ? (
        <div className="mt-5 grid gap-4 lg:grid-cols-3">
          {result.recommendations.map((recommendation, index) => (
            <div
              key={recommendation.name}
              className="h-full motion-safe:animate-rise"
              style={{ animationDelay: `${index * 90}ms` }}
            >
              <DestinationCard
                recommendation={recommendation}
                onChoose={choose}
                choosing={loadingKind === "plan" && choosingName === recommendation.name}
                disabled={loading}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="glass mt-5 p-8 text-center">
          <p className="text-sm font-semibold text-ink">No destinations came back.</p>
          <p className="mt-1 text-xs text-muted">
            Try “Search again”, add a starting city, or use a more flexible budget.
          </p>
        </div>
      )}

      <section className="glass mt-6 p-5">
        <h2 className="text-xs font-bold uppercase tracking-wide text-ink">Sources &amp; last checked</h2>
        {result.sources.length ? (
          <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {result.sources.map((source) => {
              const url = safeHttpUrl(source.url);
              if (!url) return null;
              return (
                <li key={url}>
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center gap-1.5 text-[11px] text-muted underline-offset-2 hover:text-accent hover:underline"
                  >
                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                    {source.title} · {sourceHost(url)}
                  </a>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-2 text-[11px] text-muted">
            No source links were returned for this result. Confirm prices and conditions before booking.
          </p>
        )}
        <p className="mt-3 text-[10px] text-muted">
          Pick a destination to build a full itinerary. Prices and match scores are planning
          estimates; verify before booking.
        </p>
      </section>
    </main>
  );
}
