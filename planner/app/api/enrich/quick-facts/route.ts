import { NextResponse } from "next/server";
import { z } from "zod";

import { cacheKey, getCached, setCached } from "@/lib/ai/cache";
import { applyRateLimit, NO_STORE, readJsonBody, validationError } from "@/lib/api";
import { mergeSources } from "@/lib/ai/sources";
import {
  googleAiOverview,
  googleSerp,
  isHasDataConfigured,
} from "@/lib/providers/hasdata";

export const runtime = "nodejs";
export const maxDuration = 60;

const QUICK_FACTS_TTL_MS = 30 * 60_000;

const requestSchema = z
  .object({
    destination: z.string().trim().min(1).max(160),
    location: z.string().trim().max(160).optional(),
  })
  .strict();

type QuickFacts = {
  available: boolean;
  text: string | null;
  sources: Array<{ title: string; url: string }>;
  checkedAt: string;
  note: string | null;
};

export async function POST(request: Request) {
  const limited = applyRateLimit(request);
  if (limited) return limited;

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = requestSchema.safeParse(parsedBody.body);
  if (!parsed.success) return validationError(parsed.error);

  const { destination, location } = parsed.data;

  if (!isHasDataConfigured()) {
    return NextResponse.json(
      {
        available: false,
        text: null,
        sources: [],
        checkedAt: new Date().toISOString(),
        note: "Google's quick summary needs HASDATA_API_KEY. Add it on the server to enable this card.",
      } satisfies QuickFacts,
      { headers: NO_STORE },
    );
  }

  const key = cacheKey({ provider: "quick-facts", destination, location });
  const cached = getCached<QuickFacts>(key);
  if (cached) return NextResponse.json(cached, { headers: NO_STORE });

  try {
    const query = `${destination} best time to visit typical costs what to expect`;
    const serp = await googleSerp(query, {
      location,
      gl: "in",
      hl: "en",
    });

    let overview: { text: string | null; sources: Array<{ title: string; url: string }> } | null =
      null;
    if (serp.pageToken) {
      try {
        overview = await googleAiOverview(serp.pageToken);
      } catch (error) {
        console.warn(
          "[WanderWise quick facts] AI Overview failed",
          error instanceof Error ? error.message : error,
        );
      }
    }

    const text = overview?.text ?? serp.aiOverviewText;
    const sources = mergeSources(
      overview?.sources ?? [],
      serp.aiOverviewSources,
      serp.organic.slice(0, 4).map((item) => ({ title: item.title, url: item.url })),
    );
    const result: QuickFacts = {
      available: Boolean(text),
      text: text ?? null,
      sources,
      checkedAt: new Date().toISOString(),
      note: text
        ? "AI-generated summary from Google, may contain errors."
        : "Google did not return an AI Overview for this place. Use the source links below or check a local tourism site.",
    };
    setCached(key, result, QUICK_FACTS_TTL_MS);
    return NextResponse.json(result, { headers: NO_STORE });
  } catch (error) {
    console.warn(
      "[WanderWise quick facts]",
      error instanceof Error ? error.message : error,
    );
    return NextResponse.json(
      {
        available: false,
        text: null,
        sources: [],
        checkedAt: new Date().toISOString(),
        note: "Google's quick summary is unavailable right now. The rest of the plan is unaffected.",
      } satisfies QuickFacts,
      { headers: NO_STORE },
    );
  }
}
