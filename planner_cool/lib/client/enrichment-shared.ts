import { runAllEnrichment, type CombinedEnrichmentResponse } from "@/lib/client/enrichment";
import type { EnrichmentRequest } from "@/lib/schemas/enrichment";

/**
 * One combined enrichment request per input, shared by every section on the page.
 *
 * Hotels, transport and food each mount their own hook. Without this map, a fast
 * tab switch, a double click or React strict mode's double render would fire the
 * same request two or three times. The first caller starts the request; the
 * others await the same promise.
 *
 * A finished promise is dropped after a short delay, so another page visit can
 * ask again (the server cache makes that free).
 */
const inFlight = new Map<string, Promise<CombinedEnrichmentResponse>>();

export function enrichmentCacheKey(input: EnrichmentRequest): string {
  return JSON.stringify(input);
}

export function sharedEnrichment(
  input: EnrichmentRequest,
  loader: typeof runAllEnrichment = runAllEnrichment,
  holdMs = 15_000,
): Promise<CombinedEnrichmentResponse> {
  const key = enrichmentCacheKey(input);
  const existing = inFlight.get(key);
  if (existing) return existing;

  const promise = loader(input).finally(() => {
    setTimeout(() => {
      if (inFlight.get(key) === promise) inFlight.delete(key);
    }, holdMs);
  });
  inFlight.set(key, promise);
  return promise;
}

/** Visible for tests and for a hard refresh. */
export function clearSharedEnrichment(): void {
  inFlight.clear();
}

export function sharedEnrichmentCount(): number {
  return inFlight.size;
}
