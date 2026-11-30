import { NextResponse } from "next/server";
import type { z } from "zod";

import { AiError } from "@/lib/ai/errors";
import { clientKeyFromHeaders, rateLimit } from "@/lib/rateLimit";

export const NO_STORE = { "Cache-Control": "no-store" } as const;

export function applyRateLimit(request: Request): NextResponse | null {
  const key = clientKeyFromHeaders(request.headers);
  const result = rateLimit(key);
  if (result.ok) return null;

  return NextResponse.json(
    {
      error: `Too many requests. Please wait ${result.retryAfterSeconds} seconds and try again.`,
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(result.retryAfterSeconds),
        "X-RateLimit-Remaining": "0",
        "Cache-Control": "no-store",
      },
    },
  );
}

export async function readJsonBody(
  request: Request,
): Promise<{ ok: true; body: unknown } | { ok: false; response: NextResponse }> {
  try {
    return { ok: true, body: await request.json() };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Send a valid JSON request body." },
        { status: 400, headers: NO_STORE },
      ),
    };
  }
}

export function validationError(error: z.ZodError): NextResponse {
  const issue = error.issues[0];
  const field = issue?.path.length ? issue.path.join(".") : "input";
  return NextResponse.json(
    {
      error: `Please check the form (${field}): ${issue?.message ?? "invalid value"}`,
    },
    { status: 400, headers: NO_STORE },
  );
}

export function apiErrorResponse(error: unknown): NextResponse {
  if (error instanceof AiError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.status, headers: NO_STORE },
    );
  }

  console.error("[WanderWise API]", error);
  return NextResponse.json(
    { error: "Something went wrong while creating your plan. Please try again." },
    { status: 500, headers: NO_STORE },
  );
}
