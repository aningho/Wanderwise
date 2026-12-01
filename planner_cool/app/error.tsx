"use client";

import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

import { Button, ButtonLink } from "@/components/wander";

/**
 * Route-level error boundary. Retry re-renders the segment; Back home is the
 * guaranteed escape hatch. Stack traces are only logged in development.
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
      <div className="glass relative w-full overflow-hidden p-8 text-center sm:p-12">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full border-2 border-ink/10 bg-sun/30"
        />
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full border-2 border-ink bg-sun text-ink">
          <AlertTriangle className="h-8 w-8" strokeWidth={2} aria-hidden="true" />
        </span>

        <p className="eyebrow mt-6">Something went wrong</p>
        <h1 className="display display-h2 mt-3 text-ink">We hit some turbulence</h1>
        <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-muted">
          This screen failed to load. Retrying usually fixes it, and nothing you typed has been
          sent anywhere.
        </p>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button onClick={reset} arrow={<RotateCcw className="h-4 w-4" />}>
            Retry
          </Button>
          <ButtonLink href="/" variant="secondary">
            Back home
          </ButtonLink>
        </div>
      </div>
    </main>
  );
}
