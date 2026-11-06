import { z } from "zod";

import { cacheKey, getCached, setCached } from "@/lib/ai/cache";
import { generateStructured } from "@/lib/ai/gemini";
import { addDays, parseDateOnly } from "@/lib/dates";
import { searchTavily } from "@/lib/search/tavily";
import type { DailyWeather, WeatherResult } from "@/lib/schemas/weather";

const TTL_MS = 6 * 60 * 60_000;

const typicalSchema = z.object({
  summary: z.string(),
  highC: z.number().nullable(),
  lowC: z.number().nullable(),
  rainChance: z.number().nullable(),
  sourceNames: z.array(z.string()),
});

const PROMPT = `You extract typical weather for a month from search snippets. This is NOT a
forecast. Use only values stated in the snippets; use null when a number is not stated. Do not
invent temperatures or rain probabilities. Summarise in one short sentence.`;

function monthName(date: string): string {
  const parsed = parseDateOnly(date);
  if (!parsed) return "";
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    parsed,
  );
}

export async function fetchTypicalWeather(input: {
  location: string;
  startDate?: string | null;
  endDate?: string | null;
  note?: string | null;
}): Promise<WeatherResult | null> {
  const start = input.startDate;
  const end = input.endDate;
  if (!start || !end || end < start) return null;
  if (!process.env.TAVILY_API_KEY || !process.env.GEMINI_API_KEY) return null;

  const key = cacheKey({
    provider: "typical-weather",
    location: input.location,
    start,
    end,
  });
  const cached = getCached<WeatherResult>(key);
  if (cached) return cached;

  try {
    const month = monthName(start);
    const research = await searchTavily(
      [`${input.location} typical weather ${month} average high low rainfall`],
      { maxResults: 4, ttlMs: TTL_MS },
    );
    const ai = await generateStructured({
      schema: typicalSchema,
      systemPrompt: PROMPT,
      payload: { location: input.location, month },
      research,
      maxOutputTokens: 700,
    });

    const first = parseDateOnly(start);
    const last = parseDateOnly(end);
    if (!first || !last) return null;
    const count = Math.min(21, Math.max(1, Math.round((last.getTime() - first.getTime()) / 86_400_000) + 1));
    const checkedAt = new Date().toISOString();
    const days: DailyWeather[] = Array.from({ length: count }, (_, index) => {
      const date = addDays(start, index);
      return {
        date,
        weatherCode: null,
        summary: ai.data.summary,
        highC: ai.data.highC,
        lowC: ai.data.lowC,
        rainChance: ai.data.rainChance,
        sunrise: null,
        sunset: null,
        typical: true,
        source: "search",
        checkedAt,
      };
    });

    const result: WeatherResult = {
      days,
      location: input.location,
      lat: null,
      lng: null,
      source: "search",
      checkedAt,
      note: `Typical weather, not a forecast.${ai.data.sourceNames.length ? ` Based on: ${ai.data.sourceNames.join(", ")}.` : ""}`,
      typical: true,
    };
    setCached(key, result, TTL_MS);
    return result;
  } catch (error) {
    console.warn(
      "[WanderWise typical weather]",
      error instanceof Error ? error.message : error,
    );
    return null;
  }
}
