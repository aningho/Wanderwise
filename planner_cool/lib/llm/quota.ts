import type { LlmConfig } from "@/lib/llm/config";
import type { LlmModelConfig } from "@/lib/config/llm-models";
import { memoryUsageStore } from "@/lib/llm/store-memory";
import { supabaseUsageStore } from "@/lib/llm/store-supabase";
import { hasServiceRoleKey } from "@/lib/supabase/service";
import { pacificDayStart } from "@/lib/llm/time";
import type { LlmUsageStore, ReserveOutcome } from "@/lib/llm/store";

export type EffectiveLimits = {
  rpm: number;
  tpm: number;
  rpd: number;
};

/**
 * Apply the safety margin to a model's published limits.
 *
 * The free tier is a hard wall, not a target: a burst of traffic that lands on
 * the limit produces 429s that cost a whole model. Reserving only 85% of every
 * window keeps room for clock skew between instances and for requests already
 * in flight when the window rolls.
 */
export function effectiveLimits(model: LlmModelConfig, safetyMargin: number): EffectiveLimits {
  const margin = Math.min(1, Math.max(0.5, safetyMargin));
  return {
    rpm: Math.max(1, Math.floor(model.rpm * margin)),
    tpm: Math.max(1, Math.floor(model.tpm * margin)),
    rpd: Math.max(1, Math.floor(model.rpd * margin)),
  };
}

let overrideStore: LlmUsageStore | null = null;

/** Tests and local tooling use this to swap in a fake or a fresh store. */
export function setUsageStore(store: LlmUsageStore | null): void {
  overrideStore = store;
}

export function usageStore(config: LlmConfig): LlmUsageStore {
  if (overrideStore) return overrideStore;
  if (config.usageStore === "supabase" && hasServiceRoleKey()) {
    return supabaseUsageStore();
  }
  return memoryUsageStore();
}

export type CapacityResult = {
  model: LlmModelConfig;
  limits: EffectiveLimits;
  /** Epoch ms when this model could accept a request, or 0 when it can now. */
  availableAt: number;
  remainingRpd: number;
};

export type CapacityCheck = {
  available: CapacityResult[];
  /** Fastest moment any model becomes available, or null when all are spent. */
  soonestAt: number | null;
  /** Every model is unavailable for longer than the short-wait budget. */
  degraded: boolean;
};

/** Rough token estimate. English JSON prompts sit close to four characters a token. */
export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

export async function capacityCheck(input: {
  config: LlmConfig;
  store: LlmUsageStore;
  now: number;
  tokens: number;
}): Promise<CapacityCheck> {
  const available: CapacityResult[] = [];
  let soonestAt: number | null = null;

  // One read for the whole chain: on Supabase each snapshot is a query.
  const all = await input.store.snapshots();
  const byModel = new Map(all.map((snapshot) => [snapshot.model, snapshot]));

  for (const model of input.config.modelChain) {
    const limits = effectiveLimits(model, input.config.safetyMargin);
    const snapshot = byModel.get(model.id) ?? null;
    const dayStart = pacificDayStart(input.now);

    const windowStart = snapshot?.windowStart ?? input.now;
    const windowExpired = input.now - windowStart >= 60_000;
    const windowRequests = windowExpired ? 0 : snapshot?.windowRequests ?? 0;
    const windowTokens = windowExpired ? 0 : snapshot?.windowTokens ?? 0;
    const dayRequests = snapshot && snapshot.dayStart === dayStart ? snapshot.dayRequests : 0;

    const exhausted = snapshot && snapshot.exhaustedUntil > input.now;
    const cooldown = snapshot && snapshot.cooldownUntil > input.now;
    const rpmLeft = windowRequests < limits.rpm;
    const tpmLeft = windowTokens + input.tokens <= limits.tpm;
    const rpdLeft = dayRequests < limits.rpd;

    let availableAt = 0;
    if (exhausted) availableAt = snapshot.exhaustedUntil;
    else if (cooldown) availableAt = snapshot.cooldownUntil;
    else if (!rpdLeft) availableAt = dayStart + 24 * 60 * 60_000;
    else if (!rpmLeft || !tpmLeft) availableAt = windowStart + 60_000;

    const remainingRpd = Math.max(0, limits.rpd - dayRequests);

    if (availableAt <= input.now) {
      available.push({ model, limits, availableAt: 0, remainingRpd });
    } else if (soonestAt === null || availableAt < soonestAt) {
      soonestAt = availableAt;
    }
  }

  return {
    available,
    soonestAt,
    degraded:
      available.length === 0 &&
      (soonestAt === null || soonestAt - input.now > input.config.maxWaitMs),
  };
}

export async function reserve(input: {
  store: LlmUsageStore;
  model: LlmModelConfig;
  limits: EffectiveLimits;
  tokens: number;
  now: number;
}): Promise<ReserveOutcome> {
  return input.store.reserve({
    model: input.model,
    tokens: Math.max(1, Math.round(input.tokens)),
    now: input.now,
    rpmLimit: input.limits.rpm,
    tpmLimit: input.limits.tpm,
    rpdLimit: input.limits.rpd,
    minuteStart: input.now,
    dayStart: pacificDayStart(input.now),
  });
}
