import { createHash } from "node:crypto";

import type { LlmTask } from "@/lib/llm/config";
import { hasServiceRoleKey, serviceClient } from "@/lib/supabase/service";

/**
 * Layer 1: an in-memory LRU. Cheap, survives across requests in one process and
 * is emptied by a redeploy.
 * Layer 2: the shared llm_cache table. Survives instances and redeploys.
 *
 * A cache hit must never consume quota: the gateway checks the cache before it
 * reserves anything. Failed or degraded results are never written here.
 */

const MAX_ENTRIES = 500;

type Entry = {
  value: unknown;
  expiresAt: number;
};

const globalStore = globalThis as typeof globalThis & {
  __wanderwiseLlmCache?: Map<string, Entry>;
};

function lru(): Map<string, Entry> {
  if (!globalStore.__wanderwiseLlmCache) {
    globalStore.__wanderwiseLlmCache = new Map();
  }
  return globalStore.__wanderwiseLlmCache;
}

export function llmCacheKey(input: {
  task: LlmTask;
  promptVersion: string;
  /** Model-independent: the same content is reused whichever model wrote it. */
  normalized: unknown;
  /** Keeps two different schemas for one task from sharing an entry. */
  schema?: string[];
  hint?: string | null;
}): string {
  return createHash("sha256")
    .update(input.promptVersion)
    .update("\u0000")
    .update(input.task)
    .update("\u0000")
    .update(JSON.stringify(input.normalized))
    .update("\u0000")
    .update((input.schema ?? []).join(","))
    .update("\u0000")
    .update(input.hint ?? "")
    .digest("hex");
}

export function readMemoryCache<T>(key: string, now = Date.now()): T | undefined {
  const store = lru();
  const entry = store.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= now) {
    store.delete(key);
    return undefined;
  }
  // Refresh recency: re-inserting moves the key to the end of the Map.
  store.delete(key);
  store.set(key, entry);
  return entry.value as T;
}

export function writeMemoryCache(
  key: string,
  value: unknown,
  ttlMs: number,
  now = Date.now(),
): void {
  if (ttlMs <= 0) return;
  const store = lru();
  store.delete(key);
  store.set(key, { value, expiresAt: now + ttlMs });
  while (store.size > MAX_ENTRIES) {
    const oldest = store.keys().next().value;
    if (oldest === undefined) break;
    store.delete(oldest);
  }
}

export async function readSharedCache<T>(key: string, now = Date.now()): Promise<T | undefined> {
  if (!hasServiceRoleKey()) return undefined;
  const client = serviceClient();
  if (!client) return undefined;

  const { data, error } = await client
    .from("llm_cache")
    .select("response, expires_at")
    .eq("key", key)
    .maybeSingle();
  if (error || !data) return undefined;

  const row = data as { response: unknown; expires_at: string | number | null };
  const expiresAt =
    typeof row.expires_at === "number"
      ? row.expires_at
      : row.expires_at
        ? Date.parse(row.expires_at)
        : 0;
  if (expiresAt && expiresAt <= now) return undefined;
  return row.response as T;
}

export async function writeSharedCache(input: {
  key: string;
  task: LlmTask;
  promptVersion: string;
  value: unknown;
  ttlMs: number;
}): Promise<void> {
  if (input.ttlMs <= 0 || !hasServiceRoleKey()) return;
  const client = serviceClient();
  if (!client) return;

  const now = Date.now();
  const expiresAt = new Date(now + input.ttlMs).toISOString();
  const { error } = await client.from("llm_cache").upsert(
    {
      key: input.key,
      task: input.task,
      prompt_version: input.promptVersion,
      response: input.value,
      created_at: new Date(now).toISOString(),
      expires_at: expiresAt,
    },
    { onConflict: "key" },
  );
  if (error) {
    // A broken cache must never break a plan.
    console.warn(`[WanderWise LLM] shared cache write failed: ${error.message}`);
  }
}

/** Remove entries whose TTL has passed. Called opportunistically, never on a timer. */
export async function pruneSharedCache(now = Date.now()): Promise<void> {
  if (!hasServiceRoleKey()) return;
  const client = serviceClient();
  if (!client) return;
  const { error } = await client
    .from("llm_cache")
    .delete()
    .lt("expires_at", new Date(now).toISOString());
  if (error) {
    console.warn(`[WanderWise LLM] shared cache prune failed: ${error.message}`);
  }
}

export function clearLlmCache(): void {
  lru().clear();
}
