import type { Source } from "@/lib/schemas/plan";

/**
 * Edit these lists to change where live enrichment looks.
 * MakeMyTrip is the priority source. The others are fallbacks when it returns
 * nothing useful (its live prices are often behind dynamic pages).
 */
export const HOTEL_DOMAINS = {
  primary: ["makemytrip.com"],
  fallback: ["booking.com", "goibibo.com", "tripadvisor.in"],
};

export const TRAIN_DOMAINS = {
  primary: ["makemytrip.com"],
  fallback: ["ixigo.com", "confirmtkt.com", "railyatri.in", "indianrail.gov.in"],
};

export const BUS_DOMAINS = {
  primary: ["makemytrip.com"],
  fallback: ["redbus.in", "abhibus.com"],
};

export const FLIGHT_DOMAINS = {
  primary: ["makemytrip.com"],
  fallback: ["ixigo.com", "goibibo.com"],
};

export const FOOD_DOMAINS = {
  primary: ["zomato.com", "tripadvisor.in", "swiggy.com"],
  fallback: [],
};

export const MAKE_MY_TRIP_URLS = {
  hotels: "https://www.makemytrip.com/hotels/",
  trains: "https://www.makemytrip.com/railways/",
  buses: "https://www.makemytrip.com/bus-tickets/",
  flights: "https://www.makemytrip.com/flights/",
};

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
