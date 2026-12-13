import { PACES } from "@/lib/constants";
import { llmModelChain, type LlmModelConfig } from "@/lib/config/llm-models";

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

export type LlmConfig = {
  modelChain: LlmModelConfig[];
  /** 0.85 means "only spend 85% of every limit", leaving headroom for bursts. */
  safetyMargin: number;
  maxCallsPerPlan: number;
  maxEnrichmentCalls: number;
  /** How long all models may stay busy before we give up and degrade. */
  maxWaitMs: number;
  /**
   * Longest single model call before it is aborted and the next model tried.
   * One model hanging must not consume the whole route's time budget, and the
   * error is treated as "unavailable" so the chain moves on.
   */
  requestTimeoutMs: number;
  /** Total time one callLLM may spend across the chain, including waits. */
  callDeadlineMs: number;
  /** Caps that keep the combined enrichment answer short and cheap. */
  enrichment: {
    maxHotels: number;
    maxTransport: number;
    maxFoodDays: number;
    maxOutputTokens: number;
  };
  usageStore: "supabase" | "memory";
  promptVersion: string;
  cacheTtlMs: {
    itinerary: number;
    enrichment: number;
    structure: number;
  };
  temperature: number;
};

const HOUR = 60 * 60_000;

export function llmConfig(): LlmConfig {
  const store = (process.env.LLM_USAGE_STORE ?? "memory").trim().toLowerCase();
  // Bumped for preloaded enrichment: the answer may now be grounded in Places
  // food results and the cache key includes the budget tier and age rule, so an
  // old entry must never be served under the new rules.
  const promptVersion = (process.env.PROMPT_VERSION ?? "2026-12-13.1").trim();

  return {
    modelChain: llmModelChain(),
    safetyMargin: readNumber("LLM_SAFETY_MARGIN", 0.85, 0.5, 1),
    maxCallsPerPlan: readInteger("LLM_MAX_CALLS_PER_PLAN", 3, 0, 20),
    maxEnrichmentCalls: readInteger("LLM_MAX_CALLS_PER_ENRICHMENT", 1, 0, 10),
    maxWaitMs: readInteger("LLM_MAX_WAIT_MS", 8_000, 0, 60_000),
    requestTimeoutMs: readInteger("LLM_REQUEST_TIMEOUT_MS", 45_000, 5_000, 180_000),
    callDeadlineMs: readInteger("LLM_CALL_DEADLINE_MS", 100_000, 10_000, 600_000),
    enrichment: {
      // Three tiers are enough; a fourth is a "nice to have" that lengthens the
      // answer and risks a truncation.
      maxHotels: readInteger("LLM_ENRICH_MAX_HOTELS", 4, 1, 10),
      maxTransport: readInteger("LLM_ENRICH_MAX_TRANSPORT", 4, 1, 12),
      maxFoodDays: readInteger("LLM_ENRICH_MAX_FOOD_DAYS", 21, 1, 21),
      maxOutputTokens: readInteger("LLM_ENRICH_MAX_OUTPUT_TOKENS", 6_144, 1_024, 32_768),
    },
    usageStore: store === "supabase" ? "supabase" : "memory",
    promptVersion,
    cacheTtlMs: {
      itinerary: readInteger("LLM_CACHE_TTL_ITINERARY_HOURS", 7 * 24, 0, 24 * 30) * HOUR,
      enrichment: readInteger("LLM_CACHE_TTL_ENRICHMENT_HOURS", 48, 0, 24 * 7) * HOUR,
      structure: readInteger("LLM_CACHE_TTL_STRUCTURE_HOURS", 30 * 24, 0, 24 * 90) * HOUR,
    },
    temperature: readNumber("LLM_TEMPERATURE", 0.35, 0, 1),
  };
}

/**
 * Tasks identify a prompt and therefore a response schema and cache bucket.
 * Keeping them in one place makes the admin usage report readable.
 */
export const LLM_TASKS = [
  "itinerary",
  "itinerary-repair",
  "itinerary-day",
  "shape",
  "enrichment",
  "discover",
  "safety",
  "whatif",
  "places-fallback",
] as const;

export type LlmTask = (typeof LLM_TASKS)[number];

export type QualityTier = "standard" | "escalate";

/** Which pace buckets exist, re-exported so callers do not re-declare them. */
export const LLM_PACE_BUCKETS = PACES;
