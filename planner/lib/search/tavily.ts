import { z } from "zod";

import { cacheKey, getCached, setCached } from "@/lib/ai/cache";
import { AiError } from "@/lib/ai/errors";
import type { Source } from "@/lib/schemas/plan";
import { safeHttpUrl } from "@/lib/format";

const TAVILY_ENDPOINT = "https://api.tavily.com/search";
const TAVILY_TTL_MS = 10 * 60_000;
const MAX_QUERIES = 3;
const MAX_RESULTS = 5;
const MAX_CONTENT_CHARS = 1600;

export type TavilyResult = {
  title: string;
  url: string;
  content: string;
  score?: number;
  publishedDate?: string;
};

export type ResearchResult = {
  queries: string[];
  results: TavilyResult[];
  sources: Source[];
  searchedAt: string;
};

const tavilyResponseSchema = z.object({
  results: z
    .array(
      z.object({
        title: z.string().default(""),
        url: z.string(),
        content: z.string().default(""),
        score: z.number().optional(),
        published_date: z.string().nullish(),
      }),
    )
    .default([]),
});

export function isTavilyConfigured(): boolean {
  return Boolean(process.env.TAVILY_API_KEY);
}

function tavilyErrorForStatus(status: number): AiError {
  if (status === 401 || status === 403) {
    return new AiError(
      "Tavily rejected the API key. Check TAVILY_API_KEY in .env.local.",
      500,
    );
  }
  if (status === 429) {
    return new AiError(
      "Tavily's free-tier search limit was reached. Wait a moment and try again.",
      429,
    );
  }
  if (status === 400) {
    return new AiError("Tavily rejected the search request.", 502);
  }
  return new AiError("Tavily search is temporarily unavailable. Please try again.", 502);
}

async function searchOne(query: string, maxResults: number): Promise<TavilyResult[]> {
  const key = process.env.TAVILY_API_KEY;
  if (!key) {
    throw new AiError("No Tavily API key is configured on the server.", 500);
  }

  let response: Response;
  try {
    response = await fetch(TAVILY_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        query,
        search_depth: "basic",
        chunks_per_source: 2,
        max_results: maxResults,
        topic: "general",
        include_answer: false,
        include_published_date: true,
      }),
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    throw new AiError("Could not reach Tavily search. Check your connection.", 502);
  }

  if (!response.ok) {
    throw tavilyErrorForStatus(response.status);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new AiError("Tavily returned an unreadable response.", 502);
  }

  const parsed = tavilyResponseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new AiError("Tavily returned an unexpected response.", 502);
  }

  const results: TavilyResult[] = [];
  for (const item of parsed.data.results) {
    const url = safeHttpUrl(item.url);
    if (!url) continue;

    const content = item.content.trim().slice(0, MAX_CONTENT_CHARS);
    if (!content) continue;

    results.push({
      title: item.title.trim().slice(0, 200) || url,
      url,
      content,
      score: item.score,
      publishedDate: item.published_date ?? undefined,
    });
  }

  return results;
}

/**
 * Tavily is the only live-web step. Gemini receives the trimmed results as
 * research notes, so the model cannot invent a source URL on its own.
 */
export async function searchTavily(
  rawQueries: string[],
  options: { maxResults?: number } = {},
): Promise<ResearchResult> {
  const queries = Array.from(
    new Set(
      rawQueries
        .map((query) => query.trim().slice(0, 400))
        .filter((query) => query.length > 0),
    ),
  ).slice(0, MAX_QUERIES);

  if (!queries.length) {
    return {
      queries: [],
      results: [],
      sources: [],
      searchedAt: new Date().toISOString(),
    };
  }

  const maxResults = options.maxResults ?? MAX_RESULTS;
  const key = cacheKey({
    provider: "tavily",
    queries,
    maxResults,
  });
  const cached = getCached<ResearchResult>(key);
  if (cached) return cached;

  const settled = await Promise.allSettled(
    queries.map((query) => searchOne(query, maxResults)),
  );
  const results: TavilyResult[] = [];
  const failures: unknown[] = [];

  for (const item of settled) {
    if (item.status === "fulfilled") {
      results.push(...item.value);
    } else {
      failures.push(item.reason);
    }
  }

  if (!results.length && failures.length) {
    const first = failures[0];
    if (first instanceof AiError) throw first;
    throw new AiError("Live search is unavailable right now. Please try again.", 502);
  }

  const seen = new Set<string>();
  const uniqueResults: TavilyResult[] = [];
  for (const result of results) {
    if (seen.has(result.url)) continue;
    seen.add(result.url);
    uniqueResults.push(result);
  }

  const sources = uniqueResults.map((result) => ({
    title: result.title,
    url: result.url,
  }));

  const research: ResearchResult = {
    queries,
    results: uniqueResults,
    sources,
    searchedAt: new Date().toISOString(),
  };

  setCached(key, research, TAVILY_TTL_MS);
  return research;
}
