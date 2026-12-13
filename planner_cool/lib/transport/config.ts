function readBoolean(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  return raw.trim().toLowerCase() === "true";
}

function readText(name: string, fallback: string): string {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  return raw.trim();
}

function readInteger(name: string, fallback: number, min: number, max: number): number {
  const raw = Number(process.env[name]);
  if (!Number.isFinite(raw)) return fallback;
  return Math.min(max, Math.max(min, Math.round(raw)));
}

export type TransportConfig = {
  transitousEnabled: boolean;
  transitousUrl: string;
  userAgent: string;
  cacheSeconds: number;
  dbPrices: boolean;
  maxRequestsPerPlan: number;
  airportMaxKm: number;
  openJawPenaltyMinutes: number;
};

export function transportConfig(): TransportConfig {
  return {
    transitousEnabled: readBoolean("TRANSITOUS_ENABLED", false),
    transitousUrl: readText("TRANSITOUS_URL", "https://api.transitous.org/api/v1"),
    userAgent: readText(
      "TRANSIT_USER_AGENT",
      "WanderWise/1.0 (+https://plannercool.vercel.app)",
    ),
    cacheSeconds: readInteger("TRANSIT_CACHE_SECONDS", 86_400, 0, 7 * 86_400),
    dbPrices: readBoolean("TRANSPORT_DB_PRICES", false),
    maxRequestsPerPlan: readInteger("INTERCITY_MAX_REQUESTS_PER_PLAN", 6, 0, 30),
    airportMaxKm: readInteger("AIRPORT_MAX_KM", 70, 5, 500),
    openJawPenaltyMinutes: readInteger("OPEN_JAW_PENALTY_MINUTES", 90, 0, 600),
  };
}
