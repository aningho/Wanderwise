import type { z } from "zod";

import { callLLM, toGeminiResponseSchema } from "@/lib/llm/gateway";
import type { CallBudget } from "@/lib/llm/budget";
import type { LlmTask, QualityTier } from "@/lib/llm/config";
import type { ResearchResult } from "@/lib/search/tavily";
import type { Source } from "@/lib/schemas/plan";

/**
 * DEPRECATED: this module is a thin compatibility wrapper kept for call sites
 * that still pass a `research` block and expect `sources` back.
 *
 * Every Gemini call in the app now goes through `lib/llm/gateway.ts`, which owns
 * model selection, quota tracking, caching, coalescing and fallbacks. New code
 * should call `callLLM` directly.
 */

export { toGeminiResponseSchema };

/** Mock mode skips the network entirely and keeps the UI on sample data. */
export function isMockMode(): boolean {
  return (
    process.env.MOCK_AI === "true" ||
    !process.env.GEMINI_API_KEY ||
    !process.env.TAVILY_API_KEY
  );
}

export type AiResult<T> = {
  data: T;
  sources: Source[];
  model: string;
  usage: {
    inputTokens: number;
    outputTokens: number;
  };
  degraded: boolean;
};

export type GenerateInput<S extends z.ZodType> = {
  schema: S;
  systemPrompt: string;
  payload: unknown;
  research?: ResearchResult | null;
  /** Defaults to `itinerary`; the gateway decides the cache bucket from it. */
  task?: LlmTask;
  maxOutputTokens?: number;
  qualityTier?: QualityTier;
  cacheInput?: unknown;
  cacheKey?: string;
  tokenEstimate?: number;
  budget?: CallBudget;
  validate?: (data: z.output<S>) => boolean;
};

/**
 * One structured-output call through the gateway.
 *
 * A degraded result is reported as `degraded: true` with empty data rather than
 * thrown, so callers can fall back to deterministic content. `requireData()`
 * below throws for the callers that prefer that style.
 */
export async function generateStructured<S extends z.ZodType>(
  input: GenerateInput<S>,
): Promise<AiResult<z.output<S> | null>> {
  const result = await callLLM({
    task: input.task ?? "itinerary",
    schema: input.schema,
    systemPrompt: input.systemPrompt,
    payload: input.payload,
    cacheInput: input.cacheInput,
    cacheKey: input.cacheKey,
    tokenEstimate: input.tokenEstimate,
    budget: input.budget,
    qualityTier: input.qualityTier,
    maxOutputTokens: input.maxOutputTokens ?? 8_192,
    validate: input.validate,
  });

  return {
    data: result.degraded ? null : result.data,
    sources: input.research?.sources ?? [],
    model: result.modelUsed ?? "none",
    usage: result.usage,
    degraded: result.degraded,
  };
}

/** The same call, but a degraded result throws instead of returning null data. */
export async function requireStructured<S extends z.ZodType>(
  input: GenerateInput<S>,
): Promise<AiResult<z.output<S>>> {
  const result = await generateStructured(input);
  if (result.degraded || result.data === null) {
    throw new DegradedError("model unavailable");
  }
  return { ...result, data: result.data };
}

export class DegradedError extends Error {
  constructor(reason: string) {
    super(`LLM unavailable: ${reason}`);
    this.name = "DegradedError";
  }
}
