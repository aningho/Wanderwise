import { NextResponse } from "next/server";

import { applyRateLimit, NO_STORE, readJsonBody, validationError } from "@/lib/api";
import { enrichTransport } from "@/lib/ai/enrichment";
import { enrichmentRequestSchema } from "@/lib/schemas/enrichment";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const limited = applyRateLimit(request);
  if (limited) return limited;

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = enrichmentRequestSchema.safeParse(body.body);
  if (!parsed.success) return validationError(parsed.error);

  const data = await enrichTransport(parsed.data.request, parsed.data.plan);
  return NextResponse.json(data, { headers: NO_STORE });
}
