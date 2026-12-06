import { ApiError, GoogleGenAI } from "@google/genai";
import { z } from "zod";

import { cacheKey, getCached, setCached } from "@/lib/ai/cache";
import { AiError } from "@/lib/ai/errors";
import { todayISO } from "@/lib/dates";
import type { Source } from "@/lib/schemas/plan";
import type { ResearchResult } from "@/lib/search/tavily";

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_FALLBACK_MODEL = "gemini-3.6-flash";

/**
 * Gemini truncates the JSON when it runs out of output tokens. A long trip is
 * a long plan: measured on 5 December 2026, a 4-day plan needed 9,410 tokens
 * and a 21-day plan about 32,000. The old 9,000-token cap cut plans off
 * mid-object, which is why "Plan a trip" failed for 4+ days while 1–3 day
 * trips worked.
 *
 * Both configured models allow 65,536 output tokens. This is a maximum, not a
 * reservation, so asking for all of it costs nothing on short responses and
 * removes the failure entirely. The per-call `maxOutputTokens` hint is
 * therefore ignored: a smaller cap only ever truncates a long plan.
 */
const OUTPUT_TOKEN_CEILING = 65_536;

let client: GoogleGenAI | null = null;

export function isMockMode(): boolean {
  return (
    process.env.MOCK_AI === "true" ||
    !process.env.GEMINI_API_KEY ||
    !process.env.TAVILY_API_KEY
  );
}

function getClient(): GoogleGenAI {
  if (!process.env.GEMINI_API_KEY) {
    throw new AiError("No Gemini API key is configured on the server.", 500);
  }
  if (!client) {
    client = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        // Do not let the SDK sit in its default 5-attempt retry loop while the UI waits.
        timeout: 90_000,
        retryOptions: { attempts: 1 },
      },
    });
  }
  return client;
}

/**
 * Gemini supports JSON Schema for structured output. zod 4 can produce it
 * directly; remove $schema so the SDK uses its responseSchema converter,
 * which maps nullable unions to Gemini's `nullable` flag.
 */
export function toGeminiResponseSchema(schema: z.ZodType): Record<string, unknown> {
  const jsonSchema = z.toJSONSchema(schema, { io: "output" }) as Record<string, unknown>;
  delete jsonSchema.$schema;
  return jsonSchema;
}

type GenerateInput<S extends z.ZodType> = {
  schema: S;
  systemPrompt: string;
  payload: unknown;
  research?: ResearchResult | null;
};

export type AiResult<T> = {
  data: T;
  sources: Source[];
  model: string;
  usage: {
    inputTokens: number;
    outputTokens: number;
  };
};

/**
 * One Gemini structured-output call. Tavily research is gathered before this
 * call, so the model itself has no search tool and cannot invent sources.
 */
export async function generateStructured<S extends z.ZodType>(
  input: GenerateInput<S>,
): Promise<AiResult<z.output<S>>> {
  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const fallbackModel = process.env.GEMINI_FALLBACK_MODEL || DEFAULT_FALLBACK_MODEL;
  const maxOutputTokens = OUTPUT_TOKEN_CEILING;

  const researchKey = input.research
    ? {
        queries: input.research.queries,
        results: input.research.results.map((result) => ({
          title: result.title,
          url: result.url,
          content: result.content,
          publishedDate: result.publishedDate,
        })),
      }
    : null;

  const key = cacheKey({
    provider: "gemini",
    payload: input.payload,
    research: researchKey,
    model,
    fallbackModel,
    maxOutputTokens,
    prompt: input.systemPrompt,
    schema: Object.keys(toGeminiResponseSchema(input.schema)),
  });
  const cached = getCached<AiResult<z.output<S>>>(key);
  if (cached) {
    if (process.env.NODE_ENV !== "production") {
      console.info("[WanderWise Gemini] cache hit");
    }
    return cached;
  }

  const ai = getClient();
  const responseSchema = toGeminiResponseSchema(input.schema);

  const callModel = (activeModel: string, correction?: string) =>
    ai.models.generateContent({
      model: activeModel,
      contents: JSON.stringify({
        today: todayISO(),
        payload: input.payload,
        research: input.research ?? null,
        ...(correction ? { correction } : {}),
      }),
      config: {
        systemInstruction: input.systemPrompt,
        responseMimeType: "application/json",
        responseSchema,
        maxOutputTokens,
        temperature: 0.35,
        abortSignal: AbortSignal.timeout(90_000),
      },
    });

  let usedModel = model;
  let response: Awaited<ReturnType<typeof callModel>>;
  try {
    response = await callModel(model);
  } catch (error) {
    // Aliases or a busy Flash model can fail immediately. Fall back once rather
    // than leaving the progress UI hanging on the primary model.
    if (
      fallbackModel &&
      fallbackModel !== model &&
      isFallbackEligible(error)
    ) {
      if (process.env.NODE_ENV !== "production") {
        console.warn(`[WanderWise Gemini] falling back from ${model} to ${fallbackModel}`);
      }
      usedModel = fallbackModel;
      try {
        response = await callModel(fallbackModel);
      } catch (fallbackError) {
        throw mapGeminiError(fallbackError);
      }
    } else {
      throw mapGeminiError(error);
    }
  }

  let invalidIssues = "";
  let truncated = false;
  const parse = (candidate: typeof response) => {
    // Gemini says MAX_TOKENS when the JSON was cut off. Retrying the same
    // prompt cannot help, so remember it and report something useful.
    truncated = candidate.candidates?.[0]?.finishReason === "MAX_TOKENS";
    const text = candidate.text;
    if (!text) return null;
    try {
      const json: unknown = JSON.parse(text);
      const parsed = input.schema.safeParse(json);
      if (!parsed.success) {
        invalidIssues = parsed.error.issues
          .slice(0, 4)
          .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
          .join("; ");
        return null;
      }
      return parsed.data;
    } catch {
      invalidIssues = truncated
        ? `Response was cut off after ${candidate.usageMetadata?.candidatesTokenCount ?? maxOutputTokens} tokens`
        : "Response was not valid JSON";
      return null;
    }
  };

  let data = parse(response);

  // A truncated answer is not a formatting slip, so skip the correction retry.
  if (!data && !truncated) {
    try {
      response = await callModel(
        usedModel,
        "Your previous response was not valid JSON matching the required schema. Return only the JSON object with every required field. Do not include markdown.",
      );
    } catch (error) {
      throw mapGeminiError(error);
    }
    data = parse(response);
  }

  if (!data) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(
        `[WanderWise Gemini] invalid output (truncated=${truncated}): ${invalidIssues}`,
      );
    }
    if (truncated) {
      throw new AiError(
        "This plan was too long for one response and got cut off. Try fewer days, or set GEMINI_MODEL to a model with a larger output limit.",
        502,
      );
    }
    throw new AiError(
      "Gemini returned an invalid plan. This can happen occasionally — please try again.",
      502,
    );
  }

  const usage = response.usageMetadata;
  const result: AiResult<z.output<S>> = {
    data,
    sources: input.research?.sources ?? [],
    model: usedModel,
    usage: {
      inputTokens: usage?.promptTokenCount ?? 0,
      outputTokens: usage?.candidatesTokenCount ?? 0,
    },
  };

  setCached(key, result);

  if (process.env.NODE_ENV !== "production") {
    console.info(
      `[WanderWise Gemini] model=${usedModel} in=${result.usage.inputTokens} out=${result.usage.outputTokens} research=${input.research?.results.length ?? 0}`,
    );
  }

  return result;
}

function isFallbackEligible(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  return [404, 429, 500, 502, 503, 504].includes(error.status);
}

function mapGeminiError(error: unknown): AiError {
  if (error instanceof AiError) return error;

  if (
    error instanceof Error &&
    (error.name === "AbortError" ||
      error.name === "TimeoutError" ||
      /aborted|timed out|timeout/i.test(error.message))
  ) {
    return new AiError(
      "Gemini took too long to respond. Try again, shorten the trip, or change GEMINI_MODEL.",
      504,
    );
  }

  if (error instanceof ApiError) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(`[WanderWise Gemini] ${error.status}: ${error.message}`);
    }

    if (error.status === 401 || error.status === 403) {
      return new AiError(
        "Gemini rejected the API key. Check GEMINI_API_KEY in .env.local.",
        500,
      );
    }
    if (error.status === 429) {
      return new AiError(
        "Gemini's free-tier limit was reached. Wait a moment and try again.",
        429,
      );
    }
    if (error.status === 400) {
      return new AiError(
        "Gemini rejected the request. Check GEMINI_MODEL and that the model supports structured output.",
        502,
      );
    }
    if (error.status === 503 || error.status === 502) {
      return new AiError(
        "Gemini is busy or temporarily unavailable. Try again, or change GEMINI_MODEL to another free-tier model.",
        503,
      );
    }
    if (error.status >= 500) {
      return new AiError("Gemini is temporarily unavailable. Please try again.", 502);
    }
    return new AiError("Gemini could not complete this request. Please try again.", 502);
  }

  if (process.env.NODE_ENV !== "production" && error instanceof Error) {
    console.warn(`[WanderWise Gemini] ${error.message}`);
  }
  return new AiError("Could not reach Gemini. Check your connection and try again.", 502);
}
