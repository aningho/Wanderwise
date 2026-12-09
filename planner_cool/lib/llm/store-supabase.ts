import {
  type CommitRequest,
  type LlmUsageStore,
  type ModelQuotaSnapshot,
  type ReserveOutcome,
  type ReserveRequest,
} from "@/lib/llm/store";
import { serviceClient } from "@/lib/supabase/service";

/**
 * Shared quota state for serverless deployments.
 *
 * Every mutation is a single RPC so that two instances cannot both spend the
 * same last request. See supabase/llm.sql for the SQL and the RLS note: these
 * tables are service-role only.
 */

type ReserveRpcRow = {
  ok: boolean;
  reason: string | null;
  retryAt: number | string | null;
  snapshot: ModelQuotaSnapshot;
};

function toSnapshot(value: unknown): ModelQuotaSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const number = (name: string) => Number(row[name] ?? 0);
  return {
    model: String(row.model ?? ""),
    windowStart: number("windowStart"),
    windowRequests: number("windowRequests"),
    windowTokens: number("windowTokens"),
    dayStart: number("dayStart"),
    dayRequests: number("dayRequests"),
    dayTokens: number("dayTokens"),
    cooldownUntil: number("cooldownUntil"),
    exhaustedUntil: number("exhaustedUntil"),
  };
}

function fail(message: string): never {
  throw new Error(`[WanderWise LLM] Supabase quota store failed: ${message}`);
}

export function supabaseUsageStore(): LlmUsageStore {
  const client = () => {
    const value = serviceClient();
    if (!value) fail("SUPABASE_SERVICE_ROLE_KEY is not configured.");
    return value;
  };

  return {
    async snapshot(model) {
      const { data, error } = await client()
        .from("llm_usage")
        .select("*")
        .eq("model", model)
        .maybeSingle();
      if (error) fail(error.message);
      if (!data) return null;
      const row = data as Record<string, unknown>;
      return {
        model: String(row.model ?? model),
        windowStart: Number(row.window_start ?? 0),
        windowRequests: Number(row.window_requests ?? 0),
        windowTokens: Number(row.window_tokens ?? 0),
        dayStart: Number(row.day_start ?? 0),
        dayRequests: Number(row.day_requests ?? 0),
        dayTokens: Number(row.day_tokens ?? 0),
        cooldownUntil: Number(row.cooldown_until ?? 0),
        exhaustedUntil: Number(row.exhausted_until ?? 0),
      };
    },

    async snapshots() {
      const { data, error } = await client().from("llm_usage").select("*");
      if (error) fail(error.message);
      return (data ?? []).map((row) => ({
        model: String((row as Record<string, unknown>).model ?? ""),
        windowStart: Number((row as Record<string, unknown>).window_start ?? 0),
        windowRequests: Number((row as Record<string, unknown>).window_requests ?? 0),
        windowTokens: Number((row as Record<string, unknown>).window_tokens ?? 0),
        dayStart: Number((row as Record<string, unknown>).day_start ?? 0),
        dayRequests: Number((row as Record<string, unknown>).day_requests ?? 0),
        dayTokens: Number((row as Record<string, unknown>).day_tokens ?? 0),
        cooldownUntil: Number((row as Record<string, unknown>).cooldown_until ?? 0),
        exhaustedUntil: Number((row as Record<string, unknown>).exhausted_until ?? 0),
      }));
    },

    async reserve(request: ReserveRequest): Promise<ReserveOutcome> {
      const { data, error } = await client().rpc("llm_usage_reserve", {
        p_model: request.model.id,
        p_now: request.now,
        p_tokens: request.tokens,
        p_rpm: request.rpmLimit,
        p_tpm: request.tpmLimit,
        p_rpd: request.rpdLimit,
        p_day_start: request.dayStart,
      });
      if (error) fail(error.message);

      const row = (Array.isArray(data) ? data[0] : data) as ReserveRpcRow | null;
      const snapshot = toSnapshot(row?.snapshot);
      if (!row || !snapshot) fail("reserve returned no snapshot.");

      if (row.ok) return { ok: true, snapshot: snapshot as ModelQuotaSnapshot };
      return {
        ok: false,
        reason: (row.reason ?? "rpm") as "rpm" | "tpm" | "rpd" | "cooldown" | "exhausted",
        retryAt: Number(row.retryAt ?? 0) || snapshot.dayStart + 24 * 60 * 60_000,
        snapshot: snapshot as ModelQuotaSnapshot,
      };
    },

    async commit(request: CommitRequest) {
      if (request.tokenDelta <= 0) return;
      const { error } = await client().rpc("llm_usage_commit", {
        p_model: request.model,
        p_delta: Math.round(request.tokenDelta),
      });
      if (error) fail(error.message);
    },

    async cooldown(model, until) {
      const { error } = await client().rpc("llm_usage_mark", {
        p_model: model,
        p_cooldown_until: until,
        p_exhausted_until: 0,
      });
      if (error) fail(error.message);
    },

    async exhaust(model, until) {
      const { error } = await client().rpc("llm_usage_mark", {
        p_model: model,
        p_cooldown_until: 0,
        p_exhausted_until: until,
      });
      if (error) fail(error.message);
    },

    async reset() {
      const { error } = await client().from("llm_usage").delete().neq("model", "");
      if (error) fail(error.message);
    },
  };
}
