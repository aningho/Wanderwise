import type { LlmModelConfig } from "@/lib/config/llm-models";

/**
 * Quota state is shared by every serverless instance, so it cannot live in
 * process memory in production. This interface is the seam: Postgres/Supabase
 * in production, a process-global map locally and in tests.
 *
 * All increments are "reserve then commit": a call reserves an estimate before
 * it is made and commits the real token usage afterwards. That way two
 * concurrent instances cannot both spend the same last request.
 */

export type ModelQuotaSnapshot = {
  model: string;
  /** Rolling minute window for RPM tracking: epoch ms of the window start. */
  windowStart: number;
  windowRequests: number;
  windowTokens: number;
  /** Rolling UTC day window for RPD tracking. */
  dayStart: number;
  dayRequests: number;
  dayTokens: number;
  /** Epoch ms. 0 means "no cooldown". */
  cooldownUntil: number;
  /** Epoch ms. 0 means "not exhausted". Daily exhaustion lasts until local midnight. */
  exhaustedUntil: number;
};

export type ReserveRequest = {
  model: LlmModelConfig;
  tokens: number;
  now: number;
  /**
   * Effective limits after the safety margin has been applied. The adapter does
   * not compute the margin itself so both adapters agree exactly.
   */
  rpmLimit: number;
  tpmLimit: number;
  rpdLimit: number;
  minuteStart: number;
  dayStart: number;
};

export type ReserveOutcome =
  | { ok: true; snapshot: ModelQuotaSnapshot }
  | {
      ok: false;
      reason: "rpm" | "tpm" | "rpd" | "cooldown" | "exhausted";
      retryAt: number;
      snapshot: ModelQuotaSnapshot;
    };

export type CommitRequest = {
  model: string;
  /** Extra tokens to add on top of the reservation (actual minus estimate). */
  tokenDelta: number;
  now: number;
};

export interface LlmUsageStore {
  /** Snapshot one model. Returns null when the model has never been used. */
  snapshot(model: string): Promise<ModelQuotaSnapshot | null>;
  snapshots(): Promise<ModelQuotaSnapshot[]>;
  /** Reserve one request (and an estimated token count) against a model. */
  reserve(request: ReserveRequest): Promise<ReserveOutcome>;
  /** Correct the reservation with actual usage after the call finishes. */
  commit(request: CommitRequest): Promise<void>;
  cooldown(model: string, until: number): Promise<void>;
  exhaust(model: string, until: number): Promise<void>;
  reset(): Promise<void>;
}
