"use client";

import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

import { Button, ButtonLink, GlassCard } from "@/components/wander";

/**
 * Route-level error boundary.
 *
 * The Retry button re-renders the segment (Next.js `reset`), and "Back home"
 * gives a guaranteed escape hatch. The error message is logged only in
 * development so users never see a stack trace.
 */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      console.error(error);
    }
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-2xl items-center px-4 py-16 sm:px-6">
      <GlassCard className="w-full p-8 text-center sm:p-12">
        <span
          className="mx-auto grid h-16 w-16 place-items-center rounded-2xl border border-rose-200 bg-rose-50 text-rose-700"
          aria-hidden="true"
        >
          <AlertTriangle className="h-8 w-8" strokeWidth={1.75} />
        </span>

        <p className="eyebrow mt-6">Something went wrong</p>
        <h1 className="mt-2 text-[clamp(1.75rem,4vw,2.5rem)] font-bold leading-tight tracking-[-0.02em] text-ink">
          We hit some turbulence
        </h1>
        <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-muted">
          This screen failed to load. Retrying usually fixes it, and nothing you typed has
          been sent anywhere.
        </p>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button onClick={reset} arrow={<RotateCcw className="h-4 w-4" />}>
            Retry
          </Button>
          <ButtonLink href="/" variant="secondary">
            Back home
          </ButtonLink>
        </div>
      </GlassCard>
    </main>
  );
}
