import type { Source } from "@/lib/schemas/plan";

/**
 * Edit these lists in one place. The priority source is tried first; the
 * fallback list is used only when the priority batch has no useful results.
 */
/**
 * Hotel research uses the whole web first, plus these travel sites in parallel.
 * Add or remove sites here; no hotel depends on MakeMyTrip alone.
 */
export const HOTEL_TRAVEL_SITES = [
  "makemytrip.com",
  "booking.com",
  "agoda.com",
  "goibibo.com",
  "tripadvisor.in",
  "oyorooms.com",
  "trivago.in",
  "expedia.com",
  "hostelworld.com",
] as const;

export const ENRICHMENT_DOMAINS = {
  trains: {
    priority: ["makemytrip.com"],
    fallback: ["ixigo.com", "confirmtkt.com", "railyatri.in", "indianrail.gov.in"],
  },
  buses: {
    priority: ["makemytrip.com"],
    fallback: ["redbus.in", "abhibus.com"],
  },
  flights: {
    priority: ["makemytrip.com"],
    fallback: ["ixigo.com", "cleartrip.com", "goibibo.com"],
  },
  food: {
    priority: ["zomato.com", "tripadvisor.in", "swiggy.com"],
    fallback: [],
  },
} as const;

/**
 * Plain category pages are used when there is no source-specific deep link.
 * We never guess MakeMyTrip query parameters or deep-link formats.
 */
export const MAKEMYTRIP_LINKS = {
  hotels: "https://www.makemytrip.com/hotels/",
  trains: "https://www.makemytrip.com/railways/",
  buses: "https://www.makemytrip.com/bus-tickets/",
  flights: "https://www.makemytrip.com/flights/",
} as const;

export function dedupeSources(sources: Source[]): Source[] {
  const seen = new Set<string>();
  const result: Source[] = [];

  for (const source of sources) {
    if (!source.url || seen.has(source.url)) continue;
    seen.add(source.url);
    result.push({ title: source.title || source.url, url: source.url });
  }

  return result;
}

export function mergeSources(...groups: Source[][]): Source[] {
  return dedupeSources(groups.flat());
}

export function sourceNameFor(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Source";
  }
}

export function categoryBookingUrl(
  mode: "hotels" | "trains" | "buses" | "flights",
): string {
  return MAKEMYTRIP_LINKS[mode];
}

/** A safe, non-deep search page for a provider we do not know how to link into. */
export function safeHotelSearchUrl(site?: string): string {
  const host = site?.toLowerCase() ?? "";
  if (host.includes("booking.com")) return "https://www.booking.com/";
  if (host.includes("agoda")) return "https://www.agoda.com/";
  if (host.includes("goibibo")) return "https://www.goibibo.com/hotels/";
  if (host.includes("tripadvisor")) return "https://www.tripadvisor.in/Hotels";
  if (host.includes("oyorooms")) return "https://www.oyorooms.com/";
  if (host.includes("trivago")) return "https://www.trivago.in/";
  if (host.includes("expedia")) return "https://www.expedia.co.in/";
  if (host.includes("hostelworld")) return "https://www.hostelworld.com/";
  return MAKEMYTRIP_LINKS.hotels;
}
