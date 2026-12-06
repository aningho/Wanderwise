export type DailyUsage = {
  day: string;
  count: number;
};

type UsageState = {
  day: string;
  count: number;
  exhaustedUntil: number;
};

type UsageStore = {
  __wanderwisePlacesUsage?: UsageState;
};

const globalStore = globalThis as typeof globalThis & UsageStore;

export function utcDay(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

function stateFor(now: number): UsageState {
  const store = globalStore.__wanderwisePlacesUsage;
  const day = utcDay(now);
  if (!store || store.day !== day) {
    const next: UsageState = { day, count: 0, exhaustedUntil: 0 };
    globalStore.__wanderwisePlacesUsage = next;
    return next;
  }
  return store;
}

export function consumeDailyRequest(
  limit: number,
  now = Date.now(),
): { ok: true; used: number } | { ok: false; reason: "daily_limit"; used: number } {
  const state = stateFor(now);
  if (limit <= 0) return { ok: false, reason: "daily_limit", used: state.count };
  if (state.count >= limit) {
    return { ok: false, reason: "daily_limit", used: state.count };
  }
  state.count += 1;
  return { ok: true, used: state.count };
}

export function dailyUsage(now = Date.now()): DailyUsage {
  const state = stateFor(now);
  return { day: state.day, count: state.count };
}

export function markProviderExhausted(now = Date.now(), durationMs = 10 * 60_000): void {
  stateFor(now).exhaustedUntil = now + durationMs;
}

export function isProviderExhausted(now = Date.now()): boolean {
  const state = stateFor(now);
  return state.exhaustedUntil > now;
}

export function resetPlacesUsage(): void {
  globalStore.__wanderwisePlacesUsage = undefined;
}

export function clearProviderExhausted(now = Date.now()): void {
  const state = globalStore.__wanderwisePlacesUsage;
  if (state) {
    state.exhaustedUntil = 0;
    state.day = utcDay(now);
  }
}
