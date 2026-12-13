import { ApiError, GoogleGenAI, ThinkingLevel } from "@google/genai";
import { z } from "zod";

import { todayISO } from "@/lib/dates";
import { llmConfig, type LlmConfig, type LlmTask, type QualityTier } from "@/lib/llm/config";
import type { LlmModelConfig } from "@/lib/config/llm-models";
import { startIndexFor } from "@/lib/config/llm-models";
import { budgetExhausted, spendBudget, type CallBudget } from "@/lib/llm/budget";
import {
  llmCacheKey,
  readMemoryCache,
  readSharedCache,
  writeMemoryCache,
  writeSharedCache,
} from "@/lib/llm/cache";
import { classifyLlmError, type LlmFailure } from "@/lib/llm/errors";
import {
  capacityCheck,
  effectiveLimits,
  estimateTokens,
  reserve,
  usageStore,
} from "@/lib/llm/quota";
import { createGate, type QueueGate } from "@/lib/llm/queue";
import type { LlmUsageStore } from "@/lib/llm/store";
import { nextPacificMidnight, pacificDayStart, secondsUntil } from "@/lib/llm/time";

/**
 * The single entry point for every Gemini call in WanderWise.
 *
 * Responsibilities, in order:
 *  1. cache lookup (a hit costs no quota)
 *  2. in-flight coalescing for identical concurrent requests
 *  3. call budget
 *  4. pick the first model in the chain with capacity now
 *  5. reserve quota, call, commit real usage
 *  6. on 429/5xx: cool the model down and fall through, never retry in a loop
 *  7. on invalid output: escalate exactly once to the next model
 *  8. emit one telemetry line
 *
 * When no model can answer, it returns `degraded: true` instead of throwing.
 * Callers must then use the deterministic template writer.
 */

export type StructuredRequest<S extends z.ZodType, T> = {
  task: LlmTask;
  schema: S;
  systemPrompt: string;
  /** The problem statement; keep it compact. Serialised with JSON.stringify. */
  payload: unknown;
  /** A compact, model-independent cache input. Defaults to the payload. */
  cacheInput?: unknown;
  maxOutputTokens: number;
  qualityTier?: QualityTier;
  /** Short stable description of the user's goal, used for coalescing. */
  cacheKey?: string;
  /** Pre-computed token estimate. Defaults to a chars/4 estimate. */
  tokenEstimate?: number;
  budget?: CallBudget;
  temperature?: number;
  /** Thinking level for models that support it. Floored per model. */
  thinkingLevel?: ThinkingLevel;
  /**
   * A semantic check on top of the Zod schema. Returning false counts as an
   * invalid output and triggers one escalation.
   */
  validate?: (data: z.output<S>) => boolean;
  /**
   * Only write the answer to the cache when this returns true. Used to keep an
   * empty-but-schema-valid answer (three empty enrichment sections) out of the
   * 48-hour cache, where it would be served as if it were a real result.
   */
  cacheWhen?: (data: z.output<S>) => boolean;
  /** Transform the parsed data before it is cached and returned. */
  sanitize?: (data: z.output<S>) => T;
};

export type LlmResult<T> = {
  data: T;
  modelUsed: string | null;
  fromCache: boolean;
  degraded: boolean;
  /** Why the call degraded, when it did. */
  degradedReason: string | null;
  usage: { inputTokens: number; outputTokens: number };
};

type Resolved<S extends z.ZodType> = {
  data: z.output<S>;
  model: string;
  usage: { inputTokens: number; outputTokens: number };
};

const MAX_ATTEMPTS_PER_TASK = 2;

let client: GoogleGenAI | null = null;

function geminiClient(config: LlmConfig): GoogleGenAI {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("No Gemini API key is configured on the server.");
  }
  if (!client) {
    client = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        // Per-call abort signals do the real time-boxing; this is a backstop.
        timeout: config.callDeadlineMs,
        // The gateway owns retries and fallbacks; the SDK must not retry.
        retryOptions: { attempts: 1 },
      },
    });
  }
  return client;
}

/** Reset the cached SDK client. Used by tests after stubbing the key. */
export function resetGeminiClient(): void {
  client = null;
}

/**
 * Gemini supports JSON Schema for structured output. zod 4 produces one
 * directly; remove `$schema` so the SDK uses its own converter, which maps
 * nullable unions to Gemini's `nullable` flag.
 */
export function toGeminiResponseSchema(schema: z.ZodType): Record<string, unknown> {
  const jsonSchema = z.toJSONSchema(schema, { io: "output" }) as Record<string, unknown>;
  delete jsonSchema.$schema;
  return jsonSchema;
}

// ---------------------------------------------------------------------------
// Telemetry
// ---------------------------------------------------------------------------

export type LlmTelemetry = {
  task: LlmTask;
  model: string | null;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  cacheHit: boolean;
  degraded: boolean;
  fallbackReason: string | null;
  attempt: number;
};

type TelemetrySink = (event: LlmTelemetry) => void;

const globalStore = globalThis as typeof globalThis & {
  __wanderwiseLlmTelemetry?: TelemetrySink;
};

export function setTelemetrySink(sink: TelemetrySink | null): void {
  globalStore.__wanderwiseLlmTelemetry = sink ?? undefined;
}

function emitTelemetry(event: LlmTelemetry): void {
  const sink = globalStore.__wanderwiseLlmTelemetry;
  if (sink) {
    sink(event);
    return;
  }
  if (process.env.NODE_ENV === "test") return;
  // One line, no prompts, no keys.
  console.info(
    `[llm] task=${event.task} model=${event.model ?? "none"} in=${event.inputTokens} out=${event.outputTokens} ms=${event.latencyMs} cache=${event.cacheHit ? "hit" : "miss"} attempt=${event.attempt} degraded=${event.degraded ? event.fallbackReason ?? "yes" : "no"}`,
  );
}

// ---------------------------------------------------------------------------
// Model gates: one FIFO concurrency gate per model
// ---------------------------------------------------------------------------

const gates = new Map<string, QueueGate>();

function gateFor(model: string): QueueGate {
  const existing = gates.get(model);
  if (existing) return existing;
  // Two concurrent calls per model is enough to keep a plan moving without
  // burning through a 5 RPM window faster than it refills.
  const created = createGate(2);
  gates.set(model, created);
  return created;
}

export function resetGates(): void {
  gates.clear();
}

// ---------------------------------------------------------------------------
// In-flight coalescing
// ---------------------------------------------------------------------------

const inFlight = new Map<string, Promise<unknown>>();

function coalesce<T>(key: string, run: () => Promise<T>): Promise<T> {
  const existing = inFlight.get(key);
  if (existing) return existing as Promise<T>;
  const promise = run().finally(() => {
    inFlight.delete(key);
  });
  inFlight.set(key, promise);
  return promise;
}

export function inFlightCount(): number {
  return inFlight.size;
}

// ---------------------------------------------------------------------------
// The gateway call
// ---------------------------------------------------------------------------

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function degradedResult<T>(reason: string): LlmResult<T> {
  return {
    data: undefined as T,
    modelUsed: null,
    fromCache: false,
    degraded: true,
    degradedReason: reason,
    usage: { inputTokens: 0, outputTokens: 0 },
  };
}

export async function callLLM<S extends z.ZodType, T = z.output<S>>(
  request: StructuredRequest<S, T>,
): Promise<LlmResult<T>> {
  const config = llmConfig();
  const chain = config.modelChain;
  const task = request.task;
  const startedAt = Date.now();

  if (!process.env.GEMINI_API_KEY) {
    emitTelemetry({
      task,
      model: null,
      inputTokens: 0,
      outputTokens: 0,
      latencyMs: 0,
      cacheHit: false,
      degraded: true,
      fallbackReason: "no_key",
      attempt: 0,
    });
    return degradedResult("no_key");
  }

  if (!chain.length) {
    emitTelemetry({
      task,
      model: null,
      inputTokens: 0,
      outputTokens: 0,
      latencyMs: 0,
      cacheHit: false,
      degraded: true,
      fallbackReason: "no_chain",
      attempt: 0,
    });
    return degradedResult("no_chain");
  }

  const body = JSON.stringify({ today: todayISO(), payload: request.payload });
  const tokens = Math.max(
    1,
    request.tokenEstimate ?? estimateTokens(`${request.systemPrompt}\n${body}`),
  );

  const key = llmCacheKey({
    promptVersion: config.promptVersion,
    task,
    schema: Object.keys(toGeminiResponseSchema(request.schema)),
    normalized: request.cacheInput ?? request.payload,
    hint: request.cacheKey ?? null,
  });

  // 1) Cache. A hit costs no quota, so check before anything else.
  const memoryHit = readMemoryCache<T>(key);
  if (memoryHit !== undefined) {
    emitTelemetry({
      task,
      model: null,
      inputTokens: 0,
      outputTokens: 0,
      latencyMs: Date.now() - startedAt,
      cacheHit: true,
      degraded: false,
      fallbackReason: null,
      attempt: 0,
    });
    return {
      data: memoryHit,
      modelUsed: null,
      fromCache: true,
      degraded: false,
      degradedReason: null,
      usage: { inputTokens: 0, outputTokens: 0 },
    };
  }

  // 2) Coalescing wraps everything below, including the shared cache read, so
  // two identical concurrent requests share one network call.
  return coalesce(key, async (): Promise<LlmResult<T>> => {
    const ttl = cacheTtlFor(task, config);

    try {
      const sharedHit = await readSharedCache<T>(key);
      if (sharedHit !== undefined) {
        writeMemoryCache(key, sharedHit, ttl);
        emitTelemetry({
          task,
          model: null,
          inputTokens: 0,
          outputTokens: 0,
          latencyMs: Date.now() - startedAt,
          cacheHit: true,
          degraded: false,
          fallbackReason: null,
          attempt: 0,
        });
        return {
          data: sharedHit,
          modelUsed: null,
          fromCache: true,
          degraded: false,
          degradedReason: null,
          usage: { inputTokens: 0, outputTokens: 0 },
        };
      }

      // 3) Budget.
      if (request.budget && budgetExhausted(request.budget)) {
        emitTelemetry({
          task,
          model: null,
          inputTokens: 0,
          outputTokens: 0,
          latencyMs: Date.now() - startedAt,
          cacheHit: false,
          degraded: true,
          fallbackReason: "budget",
          attempt: 0,
        });
        return degradedResult("budget");
      }

      const store = usageStore(config);
      const resolved = await attemptChain({ request, config, store, tokens });

      if (!resolved) {
        emitTelemetry({
          task,
          model: null,
          inputTokens: 0,
          outputTokens: 0,
          latencyMs: Date.now() - startedAt,
          cacheHit: false,
          degraded: true,
          fallbackReason: "no_capacity",
          attempt: 0,
        });
        return degradedResult("no_capacity");
      }

      if (request.budget) spendBudget(request.budget);

      const data = request.sanitize ? request.sanitize(resolved.data) : (resolved.data as T);

      // A caller may veto caching (an empty answer is not a result).
      const cacheable = request.cacheWhen ? request.cacheWhen(resolved.data) : true;
      if (cacheable) {
        writeMemoryCache(key, data, ttl);
        void writeSharedCache({
          key,
          task,
          promptVersion: config.promptVersion,
          value: data,
          ttlMs: ttl,
        });
      }

      emitTelemetry({
        task,
        model: resolved.model,
        inputTokens: resolved.usage.inputTokens,
        outputTokens: resolved.usage.outputTokens,
        latencyMs: Date.now() - startedAt,
        cacheHit: false,
        degraded: false,
        fallbackReason: null,
        attempt: resolved.attempt,
      });

      return {
        data,
        modelUsed: resolved.model,
        fromCache: false,
        degraded: false,
        degradedReason: null,
        usage: resolved.usage,
      };
    } catch (error) {
      if (process.env.NODE_ENV !== "production") {
        console.warn(`[WanderWise LLM] ${task} gateway failure:`, errorMessage(error));
      }
      emitTelemetry({
        task,
        model: null,
        inputTokens: 0,
        outputTokens: 0,
        latencyMs: Date.now() - startedAt,
        cacheHit: false,
        degraded: true,
        fallbackReason: "error",
        attempt: 0,
      });
      return degradedResult("error");
    }
  });
}

function cacheTtlFor(task: LlmTask, config: LlmConfig): number {
  if (task === "enrichment") return config.cacheTtlMs.enrichment;
  if (task === "shape" || task === "circuit") return config.cacheTtlMs.structure;
  if (task === "explore") return config.cacheTtlMs.explore;
  return config.cacheTtlMs.itinerary;
}

type AttemptInput<S extends z.ZodType> = {
  request: StructuredRequest<S, unknown>;
  config: LlmConfig;
  store: LlmUsageStore;
  tokens: number;
};

type ResolvedAttempt<S extends z.ZodType> = Resolved<S> & { attempt: number };

/**
 * Walk the chain, at most twice per task:
 *  - pass 1 starts at the tier's index
 *  - an *invalid answer* (schema or semantic) stops the pass and escalates
 *    exactly once to the next model up the chain
 *
 * Transient failures (429, 5xx, network) do not count as an attempt: they cool
 * the model down and fall through to the next one inside the same pass, which is
 * the whole point of an ordered chain.
 */
async function attemptChain<S extends z.ZodType>(
  input: AttemptInput<S>,
): Promise<ResolvedAttempt<S> | null> {
  const { request, config, store, tokens } = input;
  const chain = config.modelChain;

  let startIndex = startIndexFor(request.qualityTier ?? "standard", chain);
  let attempts = 0;
  let lastFailure: LlmFailure | null = null;

  while (attempts < MAX_ATTEMPTS_PER_TASK && startIndex < chain.length) {
    const outcome = await tryFrom({
      request,
      config,
      store,
      tokens,
      startIndex,
      attempt: attempts + 1,
    });

    if (outcome.resolved) return { ...outcome.resolved, attempt: attempts + 1 };

    attempts += 1;
    lastFailure = outcome.failure;
    if (outcome.invalidAt === null) break;

    // Escalate exactly one model further up the chain, once.
    const next = outcome.invalidAt + 1;
    if (next >= chain.length) break;
    startIndex = next;
  }

  if (lastFailure && process.env.NODE_ENV !== "production") {
    console.warn(`[WanderWise LLM] ${request.task} gave up: ${lastFailure.message}`);
  }
  return null;
}

type TryOutcome<S extends z.ZodType> =
  | { resolved: Resolved<S> }
  | {
      resolved: null;
      failure: LlmFailure | null;
      /** The chain index that produced an unusable answer, if any. */
      invalidAt: number | null;
    };

/**
 * One pass through the chain from `startIndex`. Returns the first valid answer,
 * or a signal that the model's output was invalid (worth one escalation).
 */
async function tryFrom<S extends z.ZodType>(input: {
  request: StructuredRequest<S, unknown>;
  config: LlmConfig;
  store: LlmUsageStore;
  tokens: number;
  startIndex: number;
  attempt: number;
}): Promise<TryOutcome<S>> {
  const { request, config, store, tokens } = input;
  const chain = config.modelChain;

  let failure: LlmFailure | null = null;
  // The whole pass, not one model, must fit in the caller's time budget.
  const deadline = Date.now() + config.callDeadlineMs;

  for (let index = input.startIndex; index < chain.length; index += 1) {
    const model = chain[index];
    const limits = effectiveLimits(model, config.safetyMargin);

    // A short wait is fine. A long one means degrade rather than stall the UI.
    const ready = await waitForModel({
      store,
      model,
      limits,
      tokens,
      // Waiting for a rate window is bounded by the short-wait budget; the whole
      // pass is separately bounded by callDeadlineMs.
      deadline: Math.min(deadline, Date.now() + config.maxWaitMs),
    });
    if (!ready) {
      // This model is unavailable for longer than the budget; try the next one
      // without spending the whole budget again.
      continue;
    }

    const gate = gateFor(model.id);
    const acquired = await gate.acquire(Math.max(0, deadline - Date.now()));
    if (!acquired) {
      failure ??= {
        kind: "rate_limited",
        status: 429,
        retryAt: null,
        daily: false,
        message: "model gate was busy past the wait budget",
      };
      continue;
    }

    try {
      const reservation = await reserve({
        store,
        model,
        limits,
        tokens,
        now: Date.now(),
      });

      if (!reservation.ok) {
        // Someone else in this fleet took the last slot.
        failure = {
          kind: reservation.reason === "rpd" ? "quota_exhausted" : "rate_limited",
          status: 429,
          retryAt: reservation.retryAt,
          daily: reservation.reason === "rpd",
          message: `reserve refused: ${reservation.reason}`,
        };
        continue;
      }

      const outcome = await callModelOnce({
        request,
        config,
        model,
        timeoutMs: Math.max(2_000, Math.min(config.requestTimeoutMs, deadline - Date.now())),
      });

      if (outcome.kind === "ok") {
        await commitUsage({ store, model, reserved: tokens, usage: outcome.usage });
        return {
          resolved: { data: outcome.data, model: model.id, usage: outcome.usage },
        };
      }

      // Keep the request count (it was really spent) but refund the tokens.
      await commitUsage({ store, model, reserved: tokens, usage: null });

      failure = outcome.failure;

      if (outcome.kind === "invalid") {
        // The model answered but the answer was unusable. Stop here: the caller
        // escalates once, and only once.
        return { resolved: null, failure, invalidAt: index };
      }

      if (outcome.failure.kind === "auth" || outcome.failure.kind === "bad_request") {
        // Every model will reject the same key or the same schema.
        return { resolved: null, failure, invalidAt: null };
      }

      if (outcome.failure.kind === "truncated") {
        // Another model with the same output cap would truncate in the same
        // place, so stop instead of paying for the same failure twice.
        return { resolved: null, failure, invalidAt: null };
      }
      // rate_limited / unavailable / network already recorded their cooldown;
      // fall through to the next model in this same pass.
    } finally {
      gate.release();
    }
  }

  return { resolved: null, failure, invalidAt: null };
}

/**
 * Wait for one model only. Resolves false when this model cannot answer before
 * the deadline, so the caller can move on to the next model in the chain.
 */
async function waitForModel(input: {
  store: LlmUsageStore;
  model: LlmModelConfig;
  limits: { rpm: number; tpm: number; rpd: number };
  tokens: number;
  deadline: number;
}): Promise<boolean> {
  const now = Date.now();
  const snapshot = await input.store.snapshot(input.model.id);
  const dayStart = pacificDayStart(now);

  const windowExpired = !snapshot || now - snapshot.windowStart >= 60_000;
  const windowRequests = windowExpired ? 0 : snapshot.windowRequests;
  const windowTokens = windowExpired ? 0 : snapshot.windowTokens;
  const dayRequests = snapshot && snapshot.dayStart === dayStart ? snapshot.dayRequests : 0;

  if (snapshot && snapshot.exhaustedUntil > now) return false;
  if (snapshot && snapshot.cooldownUntil > now) return false;
  if (dayRequests >= input.limits.rpd) return false;

  const rateLimited =
    windowRequests >= input.limits.rpm || windowTokens + input.tokens > input.limits.tpm;
  if (!rateLimited) return true;

  const availableAt = (windowExpired ? now : snapshot?.windowStart ?? now) + 60_000;
  if (availableAt > input.deadline) return false;

  await sleep(Math.max(25, availableAt - now));
  return true;
}

async function commitUsage(input: {
  store: LlmUsageStore;
  model: LlmModelConfig;
  reserved: number;
  usage: { inputTokens: number; outputTokens: number } | null;
}): Promise<void> {
  const actual = input.usage ? input.usage.inputTokens + input.usage.outputTokens : 0;
  await input.store.commit({
    model: input.model.id,
    tokenDelta: actual - input.reserved,
    now: Date.now(),
  });
}

type ModelOutcome<S extends z.ZodType> =
  | {
      kind: "ok";
      data: z.output<S>;
      usage: { inputTokens: number; outputTokens: number };
    }
  | { kind: "invalid"; failure: LlmFailure }
  | { kind: "error"; failure: LlmFailure };

/**
 * Salvage JSON that was cut off at the output cap.
 *
 * A truncated object is usually still mostly valid: closing the open string,
 * then the open brackets, recovers every complete item before the cut. This is
 * local, costs no API call, and the caller still validates the result.
 */
export function repairTruncatedJson(text: string): unknown | null {
  let candidate = text.trim();
  if (!candidate) return null;

  // Drop a dangling key or partial value after the last complete one.
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const stack: string[] = [];
    let inString = false;
    let escaped = false;

    for (let index = 0; index < candidate.length; index += 1) {
      const char = candidate[index];
      if (inString) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === '"') inString = false;
        continue;
      }
      if (char === '"') inString = true;
      else if (char === "{" || char === "[") stack.push(char === "{" ? "}" : "]");
      else if (char === "}" || char === "]") stack.pop();
    }

    let repaired = candidate;
    if (inString) repaired += '"';
    repaired = repaired.replace(/[,:\s]+$/, "");
    if (/["{,[]\s*$/.test(repaired)) {
      // The cut landed right after a separator; undo it.
      repaired = repaired.replace(/[,]\s*$/, "");
    }
    repaired += stack.reverse().join("");

    try {
      return JSON.parse(repaired);
    } catch {
      // Remove the last incomplete token and try again.
      const lastComma = Math.max(
        candidate.lastIndexOf(","),
        candidate.lastIndexOf("{"),
        candidate.lastIndexOf("["),
      );
      if (lastComma <= 0) return null;
      candidate = candidate.slice(0, lastComma);
    }
  }
  return null;
}

/**
 * One network call to one model, plus schema and semantic validation.
 * Never retries on its own.
 */
async function callModelOnce<S extends z.ZodType>(input: {
  request: StructuredRequest<S, unknown>;
  config: LlmConfig;
  model: LlmModelConfig;
  timeoutMs: number;
}): Promise<ModelOutcome<S>> {
  const { request, config, model, timeoutMs } = input;
  const ai = geminiClient(config);
  const responseSchema = toGeminiResponseSchema(request.schema);
  const contents = JSON.stringify({
    today: todayISO(),
    payload: request.payload,
  });

  let response: Awaited<ReturnType<typeof ai.models.generateContent>>;
  const thinking = thinkingFor(model, request.thinkingLevel);
  try {
    response = await ai.models.generateContent({
      model: model.id,
      contents,
      config: {
        systemInstruction: request.systemPrompt,
        responseMimeType: "application/json",
        responseSchema,
        maxOutputTokens: Math.max(256, Math.round(request.maxOutputTokens)),
        temperature: request.temperature ?? config.temperature,
        // Some models reject the low levels outright (HTTP 400), so the level is
        // floored by the model's own minimum. A null minimum sends no field.
        ...(thinking ? { thinkingConfig: { thinkingLevel: thinking } } : {}),
        abortSignal: AbortSignal.timeout(timeoutMs),
      },
    });
  } catch (error) {
    const failure = classifyLlmError(error);
    await applyCooldown(model, failure);
    return { kind: "error", failure };
  }

  const usage = {
    inputTokens: response.usageMetadata?.promptTokenCount ?? 0,
    outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
  };

  const truncated = response.candidates?.[0]?.finishReason === "MAX_TOKENS";

  // A truncated answer is never worth another API call: the response was cut at
  // the output cap. Try to close the JSON locally first; a schema-valid salvage
  // is accepted, and anything else is reported as a truncation.
  if (truncated) {
    const salvaged = response.text ? repairTruncatedJson(response.text) : null;
    if (salvaged !== null) {
      const parsed = request.schema.safeParse(salvaged);
      if (parsed.success) {
        return { kind: "ok", data: parsed.data, usage };
      }
    }
    return {
      kind: "error",
      failure: {
        kind: "truncated",
        status: null,
        retryAt: null,
        daily: false,
        message: `cut off after ${usage.outputTokens} tokens`,
      },
    };
  }

  const text = response.text;
  if (!text) {
    return {
      kind: "invalid",
      failure: {
        kind: "invalid_output",
        status: null,
        retryAt: null,
        daily: false,
        message: "empty response",
      },
    };
  }

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return {
      kind: "invalid",
      failure: {
        kind: "invalid_output",
        status: null,
        retryAt: null,
        daily: false,
        message: "response was not valid JSON",
      },
    };
  }

  const parsed = request.schema.safeParse(json);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .slice(0, 4)
      .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
      .join("; ");
    return {
      kind: "invalid",
      failure: {
        kind: "invalid_output",
        status: null,
        retryAt: null,
        daily: false,
        message: `schema: ${issues}`,
      },
    };
  }

  if (request.validate && !request.validate(parsed.data)) {
    return {
      kind: "invalid",
      failure: {
        kind: "invalid_output",
        status: null,
        retryAt: null,
        daily: false,
        message: "semantic check failed",
      },
    };
  }

  return { kind: "ok", data: parsed.data, usage };
}

const THINKING_ORDER = ["MINIMAL", "LOW", "MEDIUM", "HIGH"];

/**
 * The thinking level to actually send, or null to omit the field.
 *
 * Writing text does not need deep reasoning, so we ask for the lowest level the
 * model accepts. `gemini-4-hydrogen` and `gemini-3.8-flash` reject MINIMAL, and
 * an unknown model id has no known floor, so it gets no field at all.
 */
function thinkingFor(
  model: LlmModelConfig,
  requested?: ThinkingLevel,
): ThinkingLevel | null {
  if (model.minThinking === null) return null;
  const wanted = requested ?? ThinkingLevel.MINIMAL;
  const wantedIndex = THINKING_ORDER.indexOf(wanted);
  const floorIndex = THINKING_ORDER.indexOf(model.minThinking);
  if (wantedIndex < 0) return model.minThinking as ThinkingLevel;
  const level = THINKING_ORDER[Math.max(wantedIndex, floorIndex)] as ThinkingLevel;
  return level;
}

async function applyCooldown(model: LlmModelConfig, failure: LlmFailure): Promise<void> {
  const config = llmConfig();
  const store = usageStore(config);
  const now = Date.now();

  if (failure.kind === "quota_exhausted" || failure.daily) {
    const until = nextPacificMidnight(now);
    await store.exhaust(model.id, until);
    if (process.env.NODE_ENV !== "production") {
      console.warn(
        `[WanderWise LLM] ${model.id} daily quota exhausted; skipping it for ${secondsUntil(until)}s`,
      );
    }
    return;
  }

  if (failure.kind === "rate_limited" || failure.kind === "unavailable") {
    const until = failure.retryAt ?? now + 15_000;
    await store.cooldown(model.id, until);
  }
}

// ---------------------------------------------------------------------------
// Helpers exported for the routes and tests
// ---------------------------------------------------------------------------

/** Whether a plan can start with a real LLM call at all right now. */
export async function gatewayCapacity(tokens = 4_000): Promise<{
  degraded: boolean;
  soonestAt: number | null;
  available: string[];
}> {
  const config = llmConfig();
  if (!process.env.GEMINI_API_KEY) {
    return { degraded: true, soonestAt: null, available: [] };
  }
  const check = await capacityCheck({
    config,
    store: usageStore(config),
    now: Date.now(),
    tokens,
  });
  return {
    degraded: check.degraded || check.available.length === 0,
    soonestAt: check.soonestAt,
    available: check.available.map((candidate) => candidate.model.id),
  };
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return `${error.status}: ${error.message.slice(0, 200)}`;
  if (error instanceof Error) return error.message.slice(0, 200);
  return String(error).slice(0, 200);
}

export type { LlmUsageStore };
