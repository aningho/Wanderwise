"use client";

import { useEffect, useRef, useState } from "react";
import { Compass, Lightbulb, Sparkles } from "lucide-react";

import { formatINR } from "@/lib/budget";
import { runIdeas } from "@/lib/client/api";
import type { TripIdea, TripIdeasResponse } from "@/lib/schemas/multiCity";
import type { TripPlan } from "@/lib/schemas/plan";
import type { TripRequest } from "@/lib/schemas/tripRequest";
import { errorMessage } from "@/lib/utils";
import { PlanSection } from "@/components/plan/PlanSection";

/**
 * This section loads only when it scrolls close to the viewport. It is a cheap
 * extra call (at most two Tavily searches) and must never block the main plan.
 */
export function IdeasSection({
  plan,
  request,
  onPlanIdea,
}: {
  plan: TripPlan;
  request: TripRequest;
  onPlanIdea: (idea: TripIdea) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [started, setStarted] = useState(false);
  const [data, setData] = useState<TripIdeasResponse | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;

    if (typeof IntersectionObserver === "undefined") {
      const timer = window.setTimeout(() => setStarted(true), 0);
      return () => window.clearTimeout(timer);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setStarted(true);
          observer.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!started) return;
    let active = true;
    const controller = new AbortController();

    runIdeas(request, plan, controller.signal)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((caught) => {
        if (active && !controller.signal.aborted) setError(errorMessage(caught));
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [started, plan, request]);

  return (
    <div ref={rootRef}>
      <PlanSection
        id="ideas"
        title="Other trips you could do in the same time"
        subtitle="Three alternative route shapes that fit the same days and a similar budget."
        icon={Compass}
        className="no-print"
      >
        <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-amber-50/80 px-2.5 py-1 text-[10px] font-semibold text-amber-800">
          <Lightbulb className="h-3 w-3" aria-hidden="true" />
          Ideas only. These are not ads or sponsored.
        </p>

        {started && !data && !error ? (
          <div className="grid gap-2 sm:grid-cols-3" aria-label="Loading trip ideas">
            {[0, 1, 2].map((item) => (
              <div key={item} className="h-40 animate-pulse rounded-2xl bg-accent-soft/70" />
            ))}
          </div>
        ) : error ? (
          <p className="rounded-xl bg-rose-50/80 p-3 text-[11px] text-rose-800">{error}</p>
        ) : data && data.ideas.length ? (
          <>
            <div className="grid gap-2 sm:grid-cols-3">
              {data.ideas.map((idea) => (
                <article
                  key={idea.title}
                  className="flex flex-col rounded-2xl border border-border bg-white/45 p-3"
                >
                  <h3 className="text-xs font-bold leading-snug text-ink">{idea.title}</h3>
                  <p className="mt-1.5 text-[10px] leading-relaxed text-muted">
                    {idea.stops
                      .map(
                        (stop) =>
                          `${stop.city}${stop.country ? `, ${stop.country}` : ""} (${stop.nights}n)`,
                      )
                      .join(" → ")}
                  </p>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-ink">{idea.reason}</p>
                  <p className="mt-2 text-[10px] font-semibold text-ink">
                    {formatINR(idea.costLow)}–{formatINR(idea.costHigh)}{" "}
                    <span className="font-normal text-muted">group estimate</span>
                  </p>
                  <p className="mt-1 text-[10px] text-muted">Main transport: {idea.mainTransport}</p>
                  {idea.visaNote ? (
                    <p className="mt-1 text-[10px] text-muted">Visa: {idea.visaNote}</p>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => onPlanIdea(idea)}
                    className="btn-secondary mt-3 w-full py-1.5 text-[10px]"
                  >
                    <Sparkles className="h-3 w-3 text-accent" aria-hidden="true" />
                    Plan this trip
                  </button>
                </article>
              ))}
            </div>
            {data.assumptions.length ? (
              <p className="mt-2 text-[9px] leading-relaxed text-muted">
                {data.assumptions.join(" ")}
              </p>
            ) : null}
          </>
        ) : (
          <p className="text-[11px] leading-relaxed text-muted">
            {data?.assumptions[0] ??
              "No alternative routes were returned. Try again later or change your inputs."}
          </p>
        )}
      </PlanSection>
    </div>
  );
}
