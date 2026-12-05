"use client";

import {
  buildListingUrl,
  buildHotelUrl,
  computeStayDates,
  formatMmtDate,
  resolveCityCode,
} from "@/lib/hotels/mmt-links";
import type { TripPlan } from "@/lib/schemas/plan";

/**
 * Client-side mirror of the server link builders. Purely presentational: the
 * server response already contains the real per-hotel links, and this is only
 * used where we need a date-aware listing link (for example the empty state).
 */
export function hotelListingUrl(plan: TripPlan, destination?: string): string {
  const stay = computeStayDates({
    days: plan.facts.days,
    startDate: plan.facts.startDate,
    endDate: plan.facts.endDate,
  });

  return buildListingUrl({
    cityName: destination ?? plan.destination.name,
    checkin: stay.checkin,
    checkout: stay.checkout,
    travellers: plan.facts.travellers,
  });
}

export function hotelLinkFor(
  plan: TripPlan,
  input: { hotelId?: string | null; seoUrl?: string | null },
): { url: string; kind: "hotel" | "search" } {
  const stay = computeStayDates({
    days: plan.facts.days,
    startDate: plan.facts.startDate,
    endDate: plan.facts.endDate,
  });

  return buildHotelUrl({
    cityName: plan.destination.name,
    checkin: stay.checkin,
    checkout: stay.checkout,
    travellers: plan.facts.travellers,
    hotelId: input.hotelId ?? null,
    seoUrl: input.seoUrl ?? null,
  });
}

/** Small helper the UI uses to show the exact dates baked into a link. */
export function hotelStayLabel(plan: TripPlan): string | null {
  const stay = computeStayDates({
    days: plan.facts.days,
    startDate: plan.facts.startDate,
    endDate: plan.facts.endDate,
  });
  const checkin = formatMmtDate(stay.checkin);
  const checkout = formatMmtDate(stay.checkout);
  return checkin && checkout ? `${stay.nights} night${stay.nights === 1 ? "" : "s"}` : null;
}

export { resolveCityCode };
