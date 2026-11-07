import { NextResponse } from "next/server";

import {
  apiErrorResponse,
  applyRateLimit,
  NO_STORE,
  readJsonBody,
  validationError,
} from "@/lib/api";
import { researchForHotels } from "@/lib/ai/enrichment";
import {
  allowedSourceUrls,
  bookingUrl,
  verifiedSourceName,
  verifiedUrl,
} from "@/lib/ai/enrichmentUtils";
import { generateStructured, isMockMode } from "@/lib/ai/gemini";
import { HOTELS_PROMPT } from "@/lib/ai/prompts/enrichment";
import { MAKE_MY_TRIP_URLS } from "@/lib/ai/sources";
import { todayISO } from "@/lib/dates";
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

  try {
    const research = await researchForHotels(parsed.data);
    if (!research.results.length) {
      return unavailable("We couldn't find live hotel options for this trip.");
    }

    const ai = await generateStructured({
      schema: hotelsContentSchema,
      systemPrompt: HOTELS_PROMPT,
      payload: parsed.data,
      research,
      maxOutputTokens: 4000,
    });

    const allowed = allowedSourceUrls(ai.sources);
    const stayNights = Math.max(1, (parsed.data.days ?? 1) - 1);

    const options = ai.data.options.slice(0, 3).map((option) => {
      const pricePerNight = option.pricePerNight;
      return {
        ...option,
        totalForStay:
          option.totalForStay ??
          (pricePerNight !== null ? Math.round(pricePerNight * stayNights) : null),
        reviewHighlights: option.reviewHighlights.slice(0, 3),
        amenities: option.amenities.slice(0, 4),
        bookingUrl: bookingUrl(option.bookingUrl, allowed, MAKE_MY_TRIP_URLS.hotels),
        sourceUrl: verifiedUrl(option.sourceUrl, allowed),
        sourceName: verifiedSourceName(option.sourceUrl, allowed) ?? option.sourceName,
        checkedAt: todayISO(),
      };
    });

    const result: HotelsResult = {
      options,
      sources: ai.sources,
      checkedAt: todayISO(),
      note: options.length
        ? "Prices seen on this date. Please confirm on the booking site before paying."
        : "We couldn't find live hotel prices for this trip. Search on MakeMyTrip.",
    };

    return NextResponse.json(result, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof Error) {
      return unavailable("Live details unavailable right now.");
    }
    return apiErrorResponse(error);
  }
}
