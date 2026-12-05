import { NextResponse } from "next/server";

import {
  apiErrorResponse,
  applyRateLimit,
  NO_STORE,
  readJsonBody,
  validationError,
} from "@/lib/api";
import { researchForHotels } from "@/lib/ai/enrichment";
import { allowedSourceUrls, verifiedSourceName, verifiedUrl } from "@/lib/ai/enrichmentUtils";
import { generateStructured, isMockMode } from "@/lib/ai/gemini";
import { HOTELS_PROMPT } from "@/lib/ai/prompts/enrichment";
import { todayISO } from "@/lib/dates";
import {
  buildHotelsResponse,
  linkContextFor,
  tryBrowserProvider,
} from "@/lib/hotels/get-hotels";
import { computeStayDates } from "@/lib/hotels/mmt-links";
import {
  enrichmentRequestSchema,
  hotelsContentSchema,
  type HotelsResult,
} from "@/lib/schemas/enrichment";

export const runtime = "nodejs";
export const maxDuration = 60;

function unavailable(note: string): NextResponse<HotelsResult> {
  return NextResponse.json(
    { options: [], sources: [], checkedAt: todayISO(), note },
    { headers: NO_STORE },
  );
}

export async function POST(request: Request) {
  const limited = applyRateLimit(request);
  if (limited) return limited;

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = enrichmentRequestSchema.safeParse(parsedBody.body);
  if (!parsed.success) return validationError(parsed.error);

  if (isMockMode()) {
    return unavailable("Live details are unavailable right now.");
  }

  const input = parsed.data;

  // Dates drive every MakeMyTrip link. Missing dates fall back to a clearly
  // labelled example window instead of guessing a city code.
  const stay = computeStayDates(input);
  const assumptions = stay.assumed && stay.assumption ? [stay.assumption] : [];

  try {
    // The optional browser provider and the always-on search path run in
    // parallel. Either may return nothing; neither may crash the request.
    const [scraped, research] = await Promise.all([
      tryBrowserProvider(input),
      researchForHotels(input).catch(() => null),
    ]);

    let aiOptions: HotelsResult["options"] = [];

    if (research?.results.length) {
      const ai = await generateStructured({
        schema: hotelsContentSchema,
        systemPrompt: HOTELS_PROMPT,
        payload: input,
        research,
        maxOutputTokens: 4000,
      });

      const allowed = allowedSourceUrls(ai.sources);
      // Gemini may only organise what the research said. It never supplies
      // links, ids or price sources — those are added below from real data.
      aiOptions = ai.data.options.slice(0, 3).map((option) => ({
        ...option,
        reviewHighlights: option.reviewHighlights.slice(0, 3),
        amenities: option.amenities.slice(0, 4),
        sourceUrl: verifiedUrl(option.sourceUrl, allowed),
        sourceName: verifiedSourceName(option.sourceUrl, allowed) ?? option.sourceName,
        checkedAt: todayISO(),
      }));
    }

    if (!aiOptions.length && !scraped.length) {
      return unavailable(
        "We couldn't find live hotel prices for this trip. Search on MakeMyTrip instead.",
      );
    }

    const built = buildHotelsResponse({
      options: aiOptions,
      research,
      context: linkContextFor(input),
      scraped,
      assumptions,
    });

    const note = assumptions.length
      ? `${assumptions[0]} ${built.note ?? ""}`.trim()
      : built.note;

    const result: HotelsResult = {
      options: built.options,
      sources: built.sources,
      checkedAt: built.checkedAt,
      note:
        note ||
        (built.options.length
          ? "We couldn't find live hotel prices for this trip. Search on MakeMyTrip."
          : null),
    };

    return NextResponse.json(result, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof Error) {
      // Always leave a working search link instead of an empty section.
      return NextResponse.json(
        {
          options: [],
          sources: [],
          checkedAt: todayISO(),
          note: "Live hotel details are unavailable right now. Search on MakeMyTrip.",
        } satisfies HotelsResult,
        { headers: NO_STORE },
      );
    }
    return apiErrorResponse(error);
  }
}
