export type RoutingConfig = {
  osrmBaseUrl: string;
  osrmProfile: string;
  osrmUserAgent: string;
  osrmTimeoutMs: number;
  timeFactor: number;
  hopBufferMin: number;
  maxStops: number;
  maxRadiusKm: number;
  dayTripMinutes: number;
  priorityWeight: number;
  maxPasses: number;
  optimizerBudgetMs: number;
  totalBudgetMs: number;
  cacheSeconds: number;
};

function readNumber(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function readInteger(name: string, fallback: number, min: number, max: number): number {
  return Math.round(readNumber(name, fallback, min, max));
}

function readText(name: string, fallback: string): string {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  return raw.trim();
}

export function routingConfig(): RoutingConfig {
  return {
    osrmBaseUrl: readText("OSRM_BASE_URL", "https://router.project-osrm.org").replace(/\/+$/, ""),
    osrmProfile: readText("OSRM_PROFILE", "driving"),
    osrmUserAgent: readText("OSRM_USER_AGENT", "WanderWise/1.0"),
    osrmTimeoutMs: readInteger("OSRM_TIMEOUT_MS", 8000, 500, 60_000),
    timeFactor: readNumber("ROUTING_TIME_FACTOR", 1.35, 1, 3),
    hopBufferMin: readInteger("ROUTING_HOP_BUFFER_MIN", 5, 0, 60),
    maxStops: readInteger("ROUTING_MAX_STOPS", 24, 2, 100),
    maxRadiusKm: readNumber("ROUTING_MAX_RADIUS_KM", 60, 1, 1000),
    dayTripMinutes: readInteger("ROUTING_DAYTRIP_MINUTES", 90, 10, 600),
    priorityWeight: readNumber("ROUTING_PRIORITY_WEIGHT", 4, 0, 100),
    maxPasses: readInteger("ROUTING_MAX_PASSES", 30, 1, 500),
    optimizerBudgetMs: readInteger("ROUTING_OPTIMIZER_BUDGET_MS", 250, 10, 10_000),
    totalBudgetMs: readInteger("ROUTING_TOTAL_BUDGET_MS", 6000, 200, 60_000),
    cacheSeconds: readInteger("ROUTING_CACHE_SECONDS", 86_400, 0, 604_800),
  };
}

export const ESTIMATE_ROAD_KMH = 30;
export const ESTIMATE_DETOUR_FACTOR = 1.4;
export const MAX_EXACT_STOPS = 8;
export const MAX_PERMUTATION_STOPS = 7;

export const MEALS_MINUTES = 210;

export const PACE_WINDOWS: Record<"Relaxed" | "Balanced" | "Packed", { start: number; end: number; rest: number }> = {
  Relaxed: { start: 9 * 60, end: 20 * 60 + 30, rest: 60 },
  Balanced: { start: 8 * 60 + 30, end: 21 * 60 + 30, rest: 30 },
  Packed: { start: 7 * 60 + 30, end: 22 * 60 + 30, rest: 0 },
};

const VISIT_BY_KEYWORD: { pattern: RegExp; minutes: number }[] = [
  { pattern: /\b(fort|palace|mahal|qila|castle)\b/i, minutes: 120 },
  { pattern: /\b(museum|gallery|planetarium)\b/i, minutes: 90 },
  { pattern: /\b(temple|church|mosque|shrine|synagogue|monastery|aarti)\b/i, minutes: 45 },
  { pattern: /\b(viewpoint|view point|observation deck|sunrise point|sunset point)\b/i, minutes: 45 },
  { pattern: /\b(park|garden|botanical|lake|river|promenade)\b/i, minutes: 90 },
  { pattern: /\b(beach|island|seafront|coast)\b/i, minutes: 90 },
  { pattern: /\b(zoo|aquarium|amusement park|theme park|water park|wildlife)\b/i, minutes: 150 },
  { pattern: /\b(market|bazaar|bazar|night market)\b/i, minutes: 60 },
  { pattern: /\b(mall|shopping centre|shopping center|department store)\b/i, minutes: 90 },
];

const VISIT_BY_TYPE: Record<string, number> = {
  historical_landmark: 120,
  historical_place: 120,
  castle: 120,
  monument: 90,
  cultural_landmark: 90,
  museum: 90,
  art_gallery: 90,
  art_museum: 90,
  history_museum: 90,
  planetarium: 90,
  hindu_temple: 45,
  church: 45,
  mosque: 45,
  buddhist_temple: 45,
  shinto_shrine: 45,
  synagogue: 45,
  place_of_worship: 45,
  observation_deck: 45,
  scenic_spot: 45,
  hiking_area: 90,
  park: 90,
  city_park: 90,
  national_park: 90,
  state_park: 90,
  garden: 90,
  botanical_garden: 90,
  nature_preserve: 90,
  lake: 90,
  river: 90,
  beach: 90,
  island: 90,
  zoo: 150,
  aquarium: 150,
  wildlife_park: 150,
  wildlife_refuge: 150,
  amusement_park: 150,
  water_park: 150,
  market: 60,
  flea_market: 60,
  farmers_market: 60,
  shopping_mall: 90,
  department_store: 90,
};

export const DEFAULT_VISIT_MINUTES = 75;

export function visitMinutesFor(input: {
  name: string;
  types?: string[];
  primaryType?: string | null;
  extraKind?: string;
}): number {
  if (input.extraKind === "sunrise" || input.extraKind === "sunset") return 45;
  if (input.extraKind === "mall" || input.extraKind === "market") return 90;
  if (input.extraKind === "nightlife" || input.extraKind === "night_market" || input.extraKind === "family_night") {
    return 90;
  }

  const types = [input.primaryType, ...(input.types ?? [])].filter(
    (type): type is string => Boolean(type),
  );
  for (const type of types) {
    const minutes = VISIT_BY_TYPE[type];
    if (minutes !== undefined) return minutes;
  }
  for (const entry of VISIT_BY_KEYWORD) {
    if (entry.pattern.test(input.name)) return entry.minutes;
  }
  return DEFAULT_VISIT_MINUTES;
}

export function availableMinutesFor(input: {
  pace: string;
  availability: "full" | "arrival" | "departure";
  arrivalMinutes?: number | null;
  departureMinutes?: number | null;
}): number {
  const pace = input.pace === "Relaxed" || input.pace === "Packed" ? input.pace : "Balanced";
  const window = PACE_WINDOWS[pace];
  let start = window.start;
  let end = window.end;

  if (input.availability === "arrival" && input.arrivalMinutes != null) {
    start = Math.max(start, input.arrivalMinutes + 60);
  }
  if (input.availability === "departure" && input.departureMinutes != null) {
    end = Math.min(end, input.departureMinutes - 120);
  }

  const span = Math.max(0, end - start) - MEALS_MINUTES - window.rest;
  return Math.max(0, span);
}

export function parseClock(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = /^\s*(\d{1,2}):(\d{2})\s*(AM|PM)?\s*$/i.exec(value);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const suffix = match[3]?.toUpperCase();
  if (suffix === "PM" && hour < 12) hour += 12;
  if (suffix === "AM" && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

export function openingWindowFor(descriptions?: string[] | null): {
  opensAt: number | null;
  closesAt: number | null;
} {
  if (!descriptions?.length) return { opensAt: null, closesAt: null };

  let earliest: number | null = null;
  let latest: number | null = null;

  for (const line of descriptions) {
    const times = line.match(/(\d{1,2}(?::\d{2})?\s*(?:AM|PM)?)\s*[–\-—]\s*(\d{1,2}(?::\d{2})?\s*(?:AM|PM)?)/i);
    if (!times) continue;
    const open = parseClock(times[1].includes(":") ? times[1] : `${times[1]}:00`);
    const close = parseClock(times[2].includes(":") ? times[2] : `${times[2]}:00`);
    if (open === null || close === null) continue;
    if (earliest === null || open < earliest) earliest = open;
    const adjustedClose = close <= open ? close + 24 * 60 : close;
    if (latest === null || adjustedClose > latest) latest = adjustedClose;
  }

  return { opensAt: earliest, closesAt: latest };
}
