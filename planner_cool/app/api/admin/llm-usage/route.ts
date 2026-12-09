import { NextResponse } from "next/server";

import { apiErrorResponse, NO_STORE } from "@/lib/api";
import { llmConfig } from "@/lib/llm/config";
import { capacityCheck, effectiveLimits, usageStore } from "@/lib/llm/quota";
import { pacificDayKey, pacificDayStart, secondsUntil } from "@/lib/llm/time";

export const runtime = "nodejs";

/**
 * Today's per-model quota counters.
 *
 * Admin only: guarded by the ADMIN_API_TOKEN header. This route exposes capacity
 * information, never prompts or keys. It is read-only and safe to poll.
 */
function authorized(request: Request): boolean {
  const expected = process.env.ADMIN_API_TOKEN?.trim();
  if (!expected) return false;
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const direct = request.headers.get("x-admin-token") ?? "";
  return token === expected || direct.trim() === expected;
}

export async function GET(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Not authorized." }, { status: 401, headers: NO_STORE });
  }

  try {
    const config = llmConfig();
    const store = usageStore(config);
    const now = Date.now();
    const check = await capacityCheck({ config, store, now, tokens: 0 });
    const snapshots = new Map(
      (await store.snapshots()).map((snapshot) => [snapshot.model, snapshot]),
    );

    const models = config.modelChain.map((model) => {
      const limits = effectiveLimits(model, config.safetyMargin);
      const snapshot = snapshots.get(model.id);
      const dayCurrent = snapshot && snapshot.dayStart === pacificDayStart(now);
      const usedToday = dayCurrent ? snapshot.dayRequests : 0;

      return {
        id: model.id,
        label: model.label,
        limits,
        requestsToday: usedToday,
        tokensToday: dayCurrent ? snapshot.dayTokens : 0,
        remainingToday: Math.max(0, limits.rpd - usedToday),
        available:
          check.available.some((candidate) => candidate.model.id === model.id) &&
          !(snapshot && (snapshot.cooldownUntil > now || snapshot.exhaustedUntil > now)),
        cooldownSeconds: snapshot ? secondsUntil(snapshot.cooldownUntil, now) : 0,
        exhaustedSeconds: snapshot ? secondsUntil(snapshot.exhaustedUntil, now) : 0,
      };
    });

    return NextResponse.json(
      {
        day: pacificDayKey(now),
        store: config.usageStore,
        promptVersion: config.promptVersion,
        degradedNow: check.degraded,
        models,
      },
      { headers: NO_STORE },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
