"use client";

import { useState } from "react";
import { ExternalLink, Loader2, Sparkles } from "lucide-react";

import { runQuickFacts, type QuickFacts } from "@/lib/client/api";
import { errorMessage } from "@/lib/utils";

/**
 * Loaded only when the traveller asks for it: SERP + AI Overview cost HasData
 * credits, so this must not fire for every page view.
 */
export function QuickFactsCard({
  destination,
  location,
}: {
  destination: string;
  location?: string;
}) {
  const [data, setData] = useState<QuickFacts | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      setData(await runQuickFacts(destination, location));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="no-print mt-4 rounded-2xl border border-sky-200/70 bg-sky-50/60 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-sky-900">
          <Sparkles className="h-3 w-3" aria-hidden="true" />
          Google&apos;s quick summary
        </p>
        {!data ? (
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="rounded-full border border-sky-300/70 bg-white/70 px-2.5 py-1 text-[10px] font-semibold text-sky-900 transition hover:bg-white disabled:opacity-50"
          >
            {loading ? <Loader2 className="mr-1 inline h-3 w-3 animate-spin" aria-hidden="true" /> : null}
            {loading ? "Loading…" : "Show summary"}
          </button>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="mt-2 text-[10px] leading-relaxed text-rose-800">
          {error}
        </p>
      ) : data ? (
        <div className="mt-2">
          <p className="text-[11px] leading-relaxed text-ink">
            {data.text ?? data.note}
          </p>
          <p className="mt-1 text-[9px] font-semibold text-sky-900">
            AI-generated summary from Google, may contain errors. Check the sources before relying
            on it.
          </p>
          {data.sources.length ? (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {data.sources.slice(0, 4).map((source) => (
                <a
                  key={source.url}
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[9px] font-semibold text-sky-900 underline underline-offset-2"
                >
                  {source.title.slice(0, 40)}
                  <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                </a>
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <p className="mt-1.5 text-[10px] leading-relaxed text-sky-900/80">
          A short, AI-generated overview from Google for best time to visit and typical costs. It
          uses HasData credits only when you open it.
        </p>
      )}
    </div>
  );
}
