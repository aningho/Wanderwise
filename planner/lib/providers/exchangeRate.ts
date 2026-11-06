import "server-only";

import { z } from "zod";

import { cacheKey, getCached, setCached } from "@/lib/ai/cache";

/**
 * Frankfurter is a free, no-key exchange-rate API. Verified public docs:
 * https://frankfurter.dev/ and https://api.frankfurter.dev/v2/rates.
 * Rates are daily and must always be shown with their date.
 */
const ENDPOINT = "https://api.frankfurter.dev/v2/rates";
const TTL_MS = 6 * 60 * 60_000;

const COUNTRY_CURRENCY: Record<string, string> = {
  india: "INR",
  "united arab emirates": "AED",
  uae: "AED",
  "united states": "USD",
  usa: "USD",
  "united kingdom": "GBP",
  uk: "GBP",
  france: "EUR",
  germany: "EUR",
  spain: "EUR",
  italy: "EUR",
  netherlands: "EUR",
  portugal: "EUR",
  greece: "EUR",
  japan: "JPY",
  singapore: "SGD",
  thailand: "THB",
  "sri lanka": "LKR",
  nepal: "NPR",
  bhutan: "BTN",
  maldives: "MVR",
  indonesia: "IDR",
  malaysia: "MYR",
  vietnam: "VND",
  australia: "AUD",
  canada: "CAD",
  switzerland: "CHF",
  turkey: "TRY",
  egypt: "EGP",
  "south africa": "ZAR",
  kenya: "KES",
};

export function currencyForCountry(country?: string | null): string | null {
  if (!country) return null;
  const key = country.trim().toLowerCase();
  if (COUNTRY_CURRENCY[key]) return COUNTRY_CURRENCY[key];
  const match = Object.entries(COUNTRY_CURRENCY).find(([name]) => key.includes(name));
  return match?.[1] ?? null;
}

const rateRowSchema = z.object({
  date: z.string(),
  base: z.string(),
  quote: z.string(),
  rate: z.number(),
});

export type ExchangeRates = {
  base: "INR";
  date: string;
  rates: Array<{ country: string; currency: string; rateToInr: number }>;
  source: "Frankfurter";
};

export async function fetchExchangeRates(
  countries: string[],
): Promise<ExchangeRates | null> {
  const requested = new Map<string, string>();
  for (const country of countries) {
    const currency = currencyForCountry(country);
    if (currency && currency !== "INR") requested.set(currency, country);
  }
  if (!requested.size) return null;

  const quotes = [...requested.keys()].sort();
  const key = cacheKey({ provider: "frankfurter", base: "INR", quotes });
  const cached = getCached<ExchangeRates>(key);
  if (cached) return cached;

  const url = new URL(ENDPOINT);
  url.searchParams.set("base", "INR");
  url.searchParams.set("quotes", quotes.join(","));

  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`Frankfurter ${response.status}`);
    const payload: unknown = await response.json();
    const rows = z.array(rateRowSchema).safeParse(payload);
    if (!rows.success || !rows.data.length) return null;

    const date = rows.data[0]?.date;
    if (!date) return null;

    const result: ExchangeRates = {
      base: "INR",
      date,
      rates: rows.data
        .map((row) => {
          const country = requested.get(row.quote.toUpperCase());
          if (!country || row.rate <= 0) return null;
          return {
            country,
            currency: row.quote.toUpperCase(),
            // Frankfurter returns 1 INR -> quote. Store INR per 1 unit.
            rateToInr: Math.round((1 / row.rate) * 100) / 100,
          };
        })
        .filter((row): row is { country: string; currency: string; rateToInr: number } =>
          Boolean(row),
        ),
      source: "Frankfurter",
    };
    setCached(key, result, TTL_MS);
    return result;
  } catch (error) {
    console.warn(
      "[WanderWise exchange rates]",
      error instanceof Error ? error.message : error,
    );
    return null;
  }
}
