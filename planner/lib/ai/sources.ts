import type { Source } from "@/lib/schemas/plan";

/**
 * Edit these lists in one place. The priority source is tried first; the
 * fallback list is used only when the priority batch has no useful results.
 */
export const ENRICHMENT_DOMAINS = {
  hotels: {
    priority: ["makemytrip.com"],
    fallback: ["booking.com", "goibibo.com", "tripadvisor.in"],
  },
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
