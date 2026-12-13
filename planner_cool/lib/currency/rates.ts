import staticRates from "@/lib/currency/static-rates.json";
import { COUNTRIES } from "@/lib/geo/countries";
import { homeCurrency } from "@/lib/config/home";

export type RateSource = "live" | "static";

export type RateInfo = {
  currency: string;
  rate: number;
  source: RateSource;
  asOf: string;
};

type CacheEntry = {
  info: RateInfo;
  expiresAt: number;
};

const cache = new Map<string, CacheEntry>();

const SYMBOLS = new Map<string, string>();
for (const country of COUNTRIES) {
  if (!SYMBOLS.has(country.currency)) SYMBOLS.set(country.currency, country.symbol);
}
SYMBOLS.set("INR", "₹");

export function clearRateCache(): void {
  cache.clear();
}

function cacheSeconds(): number {
  const value = Number(process.env.CURRENCY_CACHE_SECONDS ?? 43_200);
  return Number.isFinite(value) ? Math.max(0, value) : 43_200;
}

function staticInfo(currency: string): RateInfo | null {
  const table = staticRates as {
    asOf?: string;
    rates?: Record<string, number>;
  };
  const rate = table.rates?.[currency];
  if (typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0) return null;
  return {
    currency,
    rate,
    source: "static",
    asOf: table.asOf ?? "unknown",
  };
}

async function fetchLive(currency: string): Promise<RateInfo | null> {
  const url = `https://api.frankfurter.dev/v2/rate/${encodeURIComponent(currency)}/${encodeURIComponent(homeCurrency())}`;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(6_000),
      });
      if (response.status >= 500 && attempt === 0) continue;
      if (!response.ok) return null;
      const payload = (await response.json()) as {
        date?: string;
        base?: string;
        quote?: string;
        rate?: number;
      };
      if (
        typeof payload.rate !== "number" ||
        !Number.isFinite(payload.rate) ||
        payload.rate <= 0
      ) {
        return null;
      }
      return {
        currency,
        rate: payload.rate,
        source: "live",
        asOf: payload.date ?? new Date().toISOString().slice(0, 10),
      };
    } catch {
      if (attempt === 0) continue;
      return null;
    }
  }
  return null;
}

export async function getRateToInr(currencyCode: string | null | undefined): Promise<RateInfo | null> {
  const currency = (currencyCode ?? "").trim().toUpperCase();
  if (!currency) return null;
  const target = homeCurrency();
  if (currency === target) {
    return {
      currency,
      rate: 1,
      source: "live",
      asOf: new Date().toISOString().slice(0, 10),
    };
  }

  const now = Date.now();
  const cached = cache.get(currency);
  if (cached && cached.expiresAt > now) return cached.info;

  const live = await fetchLive(currency);
  const info = live ?? staticInfo(currency);
  if (info) {
    cache.set(currency, {
      info,
      expiresAt: now + cacheSeconds() * 1000,
    });
  }
  return info;
}

export function roundInr(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  if (amount > 100) return Math.round(amount / 10) * 10;
  return Math.round(amount);
}

export function convertToInr(amount: number, rate: RateInfo | null): number | null {
  if (!rate || !Number.isFinite(amount) || amount < 0) return null;
  return roundInr(amount * rate.rate);
}

export function currencySymbol(currency: string | null | undefined): string {
  const code = (currency ?? "").trim().toUpperCase();
  return SYMBOLS.get(code) ?? code;
}

function formatNumber(amount: number): string {
  const digits = Math.abs(amount) < 100 ? 2 : 0;
  return new Intl.NumberFormat("en", {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  }).format(amount);
}

export function formatLocalAmount(amount: number, currency: string): string {
  return `${currencySymbol(currency)}${formatNumber(amount)}`;
}

export function formatInrAmount(amount: number): string {
  return `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(roundInr(amount))}`;
}

export function formatLocalAndInr(
  amount: number,
  currency: string,
  rate: RateInfo | null,
): { local: string; inr: string | null } {
  const inr = convertToInr(amount, rate);
  return {
    local: formatLocalAmount(amount, currency),
    inr: inr === null ? null : `about ${formatInrAmount(inr)}`,
  };
}

export function rateNote(rate: RateInfo | null): string | null {
  if (!rate) return null;
  return `Converted at about ${formatInrAmount(rate.rate)} per ${rate.currency} (${rate.asOf})`;
}
