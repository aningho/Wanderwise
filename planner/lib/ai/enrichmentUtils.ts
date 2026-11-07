import { safeHttpUrl, sourceHost } from "@/lib/format";
import type { Source } from "@/lib/schemas/plan";

export function allowedSourceUrls(sources: Source[]): Set<string> {
  return new Set(
    sources.map((source) => safeHttpUrl(source.url)).filter((url): url is string => Boolean(url)),
  );
}

/** Only keep a URL that Tavily really returned. */
export function verifiedUrl(url: string | null, allowed: Set<string>): string | null {
  const safe = url ? safeHttpUrl(url) : null;
  return safe && allowed.has(safe) ? safe : null;
}

/** Booking buttons: verified URL or a safe MakeMyTrip category page. */
export function bookingUrl(
  url: string | null,
  allowed: Set<string>,
  fallback: string,
): string {
  const safe = url ? safeHttpUrl(url) : null;
  if (safe && (allowed.has(safe) || safe.startsWith("https://www.makemytrip.com/"))) {
    return safe;
  }
  return fallback;
}

export function verifiedSourceName(
  url: string | null,
  allowed: Set<string>,
): string | null {
  const safe = verifiedUrl(url, allowed);
  return safe ? sourceHost(safe) : null;
}
