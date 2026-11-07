import { NextResponse } from "next/server";

import {
  apiErrorResponse,
  applyRateLimit,
  NO_STORE,
  readJsonBody,
  validationError,
} from "@/lib/api";
import { researchForTransport } from "@/lib/ai/enrichment";
import {
  allowedSourceUrls,
  bookingUrl,
  verifiedSourceName,
  verifiedUrl,
} from "@/lib/ai/enrichmentUtils";
import { generateStructured, isMockMode } from "@/lib/ai/gemini";
import { TRANSPORT_PROMPT } from "@/lib/ai/prompts/enrichment";
import { MAKE_MY_TRIP_URLS } from "@/lib/ai/sources";
import { todayISO } from "@/lib/dates";
import {
  enrichmentRequestSchema,
  transportContentSchema,
  type TransportResult,
} from "@/lib/schemas/enrichment";

export const runtime = "nodejs";
export const maxDuration = 60;

function fallbackUrl(mode: "Train" | "Bus" | "Flight"): string {
  if (mode === "Train") return MAKE_MY_TRIP_URLS.trains;
  if (mode === "Bus") return MAKE_MY_TRIP_URLS.buses;
  return MAKE_MY_TRIP_URLS.flights;
}

function unavailable(note: string): NextResponse<TransportResult> {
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
    const research = await researchForTransport(parsed.data);
    if (!research.results.length) {
      return unavailable("We couldn't find live transport options for this trip.");
    }

    const ai = await generateStructured({
      schema: transportContentSchema,
      systemPrompt: TRANSPORT_PROMPT,
      payload: parsed.data,
      research,
      maxOutputTokens: 5000,
    });

    const allowed = allowedSourceUrls(ai.sources);

    const options = ai.data.options.slice(0, 12).map((option) => {
      const cheapestFare = option.fares
        .map((fare) => fare.price)
        .filter((price): price is number => typeof price === "number")
        .sort((a, b) => a - b)[0];

      return {
        ...option,
        fare: option.fare ?? cheapestFare ?? null,
        bookingUrl: bookingUrl(
          option.bookingUrl,
          allowed,
          fallbackUrl(option.mode),
        ),
        sourceUrl: verifiedUrl(option.sourceUrl, allowed),
        sourceName: verifiedSourceName(option.sourceUrl, allowed) ?? option.sourceName,
        checkedAt: todayISO(),
      };
    });

    const result: TransportResult = {
      options,
      sources: ai.sources,
      checkedAt: todayISO(),
      note: options.length
        ? "Prices seen on this date. Please confirm on the booking site before paying."
        : "We couldn't find live transport options. Search on MakeMyTrip.",
    };

    return NextResponse.json(result, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof Error) {
      return unavailable("Live details unavailable right now.");
    }
    return apiErrorResponse(error);
  }
}
