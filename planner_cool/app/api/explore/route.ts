import { NextResponse } from "next/server";

import { applyRateLimit, NO_STORE, readJsonBody, validationError } from "@/lib/api";
import { homeCountry } from "@/lib/config/home";
import { exploreCacheHint, normalizeExploreQuery } from "@/lib/explore/cache";
import { EXPLORE_PROMPT } from "@/lib/explore/prompt";
import {
  exploreModelSchema,
  exploreRequestSchema,
  exploreResponseSchema,
} from "@/lib/explore/schema";
import { enforceExploreScope, targetsForScope } from "@/lib/explore/suggest";
import type { ExploreResponse } from "@/lib/explore/types";
import { homeAirportFromText } from "@/lib/geo/airports";
import { countryByIso2 } from "@/lib/geo/countries";
import { geocodeCity } from "@/lib/geo/geocode";
import { callLLM } from "@/lib/llm/gateway";

export const runtime = "nodejs";
export const maxDuration = 60;

async function resolveHomeCountry(from: string | undefined): Promise<string> {
  const fallback = homeCountry();
  if (!from) return fallback;

  const airport = homeAirportFromText(from);
  if (airport) return airport.country;

  const city = await geocodeCity(from);
  return city?.countryIso2 || fallback;
}

export async function POST(request: Request) {
  const limited = applyRateLimit(request);
  if (limited) return limited;

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = exploreRequestSchema.safeParse(body.body);
  if (!parsed.success) return validationError(parsed.error);

  const { q, from, scope } = parsed.data;
  const normalized = normalizeExploreQuery(q);
  const home = await resolveHomeCountry(from);
  const targets = targetsForScope(scope);

  const result = await callLLM({
    task: "explore",
    schema: exploreModelSchema,
    systemPrompt: EXPLORE_PROMPT,
    payload: {
      curiosity: q,
      normalizedQuery: normalized,
      homeCountry: home,
      homeCountryName: countryByIso2(home)?.name ?? home,
      scope,
      counts: targets,
      totalIdeas: targets.domestic + targets.international,
    },
    cacheInput: { query: normalized, scope, homeCountry: home },
    cacheKey: exploreCacheHint(normalized, scope, home),
    maxOutputTokens: 3_200,
    tokenEstimate: 1_400,
    validate: (data) => data.ideas.length > 0,
  });

  const ideas = enforceExploreScope({
    modelIdeas: result.degraded ? [] : result.data.ideas,
    scope,
    homeCountry: home,
    fromText: from,
  });

  const response: ExploreResponse = {
    ideas,
    homeCountry: home,
    scope,
    generatedAt: new Date().toISOString(),
    cached: result.fromCache,
    source: result.degraded ? "packages" : "gemini",
  };

  console.info(
    `[explore] scope=${scope} home=${home} ideas=${ideas.length} gemini=${result.degraded || result.fromCache ? 0 : 1} cached=${result.fromCache} google=0 tavily=0`,
  );

  return NextResponse.json(exploreResponseSchema.parse(response), {
    headers: NO_STORE,
  });
}
