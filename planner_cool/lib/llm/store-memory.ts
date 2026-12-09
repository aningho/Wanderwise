import {
  type CommitRequest,
  type LlmUsageStore,
  type ModelQuotaSnapshot,
  type ReserveOutcome,
  type ReserveRequest,
} from "@/lib/llm/store";
import { pacificDayStart } from "@/lib/llm/time";

/**
 * Process-local quota state. Correct for local development, tests and a single
 * long-lived server; NOT correct on serverless, where instances do not share
 * memory. Use LLM_USAGE_STORE=supabase in production.
 */

type MemoryState = Map<string, ModelQuotaSnapshot>;

const globalStore = globalThis as typeof globalThis & {
  __wanderwiseLlmUsage?: MemoryState;
};

function state(): MemoryState {
  if (!globalStore.__wanderwiseLlmUsage) {
    globalStore.__wanderwiseLlmUsage = new Map();
  }
  return globalStore.__wanderwiseLlmUsage;
}

function blank(model: string, now: number): ModelQuotaSnapshot {
  return {
    model,
    windowStart: now,
    windowRequests: 0,
    windowTokens: 0,
    dayStart: pacificDayStart(now),
    dayRequests: 0,
    dayTokens: 0,
    cooldownUntil: 0,
    exhaustedUntil: 0,
  };
}

/**
 * Roll the windows forward and return the snapshot that is current at `now`.
 * The caller must not mutate the stored object directly.
 */
function current(model: string, now: number): ModelQuotaSnapshot {
  const store = state();
  const existing = store.get(model);
  const snapshot = existing ? { ...existing } : blank(model, now);

  // A minute window that has fully passed is empty.
  if (now - snapshot.windowStart >= 60_000) {
    snapshot.windowStart = now;
    snapshot.windowRequests = 0;
    snapshot.windowTokens = 0;
  }

  // Gemini resets daily quota at midnight Pacific.
  const today = pacificDayStart(now);
  if (snapshot.dayStart !== today) {
    snapshot.dayStart = today;
    snapshot.dayRequests = 0;
    snapshot.dayTokens = 0;
  }

  if (snapshot.cooldownUntil <= now) snapshot.cooldownUntil = 0;
  if (snapshot.exhaustedUntil <= now) snapshot.exhaustedUntil = 0;

  store.set(model, snapshot);
  return snapshot;
}

function save(snapshot: ModelQuotaSnapshot): void {
  state().set(snapshot.model, snapshot);
}

export function memoryUsageStore(): LlmUsageStore {
  return {
    async snapshot(model) {
      return state().get(model) ?? null;
    },

    async snapshots() {
      return Array.from(state().values());
    },

    async reserve(request: ReserveRequest): Promise<ReserveOutcome> {
      const snapshot = current(request.model.id, request.now);

      const retryForWindow = () => snapshot.windowStart + 60_000;
      const retryForDay = () => snapshot.exhaustedUntil || snapshot.dayStart + 24 * 60 * 60_000;

      if (snapshot.exhaustedUntil > request.now) {
        return { ok: false, reason: "exhausted", retryAt: snapshot.exhaustedUntil, snapshot };
      }
      if (snapshot.cooldownUntil > request.now) {
        return { ok: false, reason: "cooldown", retryAt: snapshot.cooldownUntil, snapshot };
      }
      if (request.rpdLimit > 0 && snapshot.dayRequests >= request.rpdLimit) {
        return { ok: false, reason: "rpd", retryAt: retryForDay(), snapshot };
      }
      if (request.rpmLimit > 0 && snapshot.windowRequests >= request.rpmLimit) {
        return { ok: false, reason: "rpm", retryAt: retryForWindow(), snapshot };
      }
      if (
        request.tpmLimit > 0 &&
        snapshot.windowTokens + request.tokens > request.tpmLimit
      ) {
        return { ok: false, reason: "tpm", retryAt: retryForWindow(), snapshot };
      }

      snapshot.windowRequests += 1;
      snapshot.windowTokens += request.tokens;
      snapshot.dayRequests += 1;
      snapshot.dayTokens += request.tokens;
      save(snapshot);
      return { ok: true, snapshot };
    },

    async commit(request: CommitRequest) {
      const snapshot = current(request.model, request.now);
      const delta = Math.max(0, request.tokenDelta);
      if (!delta) return;
      snapshot.windowTokens += delta;
      snapshot.dayTokens += delta;
      save(snapshot);
    },

    async cooldown(model, until) {
      const snapshot = current(model, Date.now());
      snapshot.cooldownUntil = Math.max(snapshot.cooldownUntil, until);
      save(snapshot);
    },

    async exhaust(model, until) {
      const snapshot = current(model, Date.now());
      snapshot.exhaustedUntil = Math.max(snapshot.exhaustedUntil, until);
      save(snapshot);
    },

    async reset() {
      state().clear();
    },
  };
}

export function resetMemoryUsage(): void {
  state().clear();
}
