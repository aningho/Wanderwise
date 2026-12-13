import { getRateToInr } from "@/lib/currency/rates";
import { transportConfig } from "@/lib/transport/config";
import type { IntercityLegInput, TransportFare } from "@/lib/transport/types";

const DB_BASE = "https://v6.db.transport.rest";

type DbLocation = { id?: string; type?: string };

async function stationId(lat: number, lng: number): Promise<string | null> {
  const url = `${DB_BASE}/locations?query=${lat},${lng}&results=1`;
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(6_000),
  });
  if (!response.ok) return null;
  const payload = (await response.json()) as DbLocation[] | { locations?: DbLocation[] };
  const locations = Array.isArray(payload) ? payload : payload.locations ?? [];
  const station = locations.find((location) => location.id && location.type !== "address");
  return station?.id ?? null;
}

type DbJourney = {
  price?: { amount?: number; currency?: string };
  tickets?: Array<{ price?: { amount?: number; currency?: string } }>;
};

export async function fetchDbFare(
  input: IntercityLegInput,
): Promise<TransportFare | null> {
  const config = transportConfig();
  if (!config.dbPrices) return null;
  if (input.fromCountryIso2?.toUpperCase() !== "DE" || input.toCountryIso2?.toUpperCase() !== "DE") {
    return null;
  }

  try {
    const from = await stationId(input.fromCoords.lat, input.fromCoords.lng);
    const to = await stationId(input.toCoords.lat, input.toCoords.lng);
    if (!from || !to) return null;

    const url = `${DB_BASE}/journeys?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&results=1&stopovers=false&tickets=true`;
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(6_000),
    });
    if (!response.ok) return null;

    const payload = (await response.json()) as { journeys?: DbJourney[] };
    const journey = payload.journeys?.[0];
    if (!journey) return null;
    const price = journey.price ?? journey.tickets?.find((ticket) => ticket.price)?.price;
    const amount = price?.amount;
    const currency = price?.currency;
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0 || !currency) {
      return null;
    }

    const rate = await getRateToInr(currency);
    if (!rate) return null;
    const inr = Math.round(amount * rate.rate);
    return {
      minInr: inr,
      maxInr: inr,
      localMin: amount,
      localMax: amount,
      currency,
    };
  } catch {
    return null;
  }
}
