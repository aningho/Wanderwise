/**
 * MakeMyTrip city codes ("CT...").
 *
 * IMPORTANT: a wrong code makes MakeMyTrip silently show hotels from a
 * different town, so only add a city here when you have seen its code in a
 * real makemytrip.com URL (for example `...&city=CTGOI&locusId=CTGOI...`).
 * Everything else must fall back to the plain /hotels/ page.
 *
 * Codes verified from real MakeMyTrip URLs:
 * - Goa     → CTGOI  (not CTGOA, which the owner's script used)
 * - Dubai   → CTDUB
 * - Shimla  → CTSLV
 * - Sonmarg → CTXSQ
 */
export const MMT_CITY_CODES: Record<string, string> = {
  goa: "CTGOI",
  dubai: "CTDUB",
  shimla: "CTSLV",
  sonmarg: "CTXSQ",
  // Common spelling of Sonmarg.
  sonamarg: "CTXSQ",
};

/** Lowercase, strip accents/punctuation and a trailing country name. */
export function normalizeCityName(cityName: string): string {
  return cityName
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\b(india|bharat)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
