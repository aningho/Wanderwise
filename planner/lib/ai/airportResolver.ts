import { z } from "zod";

import { generateStructured } from "@/lib/ai/gemini";

const airportSchema = z.object({
  fromCode: z.string().nullable(),
  fromAirportCity: z.string().nullable(),
  fromGroundTransfer: z.string().nullable(),
  toCode: z.string().nullable(),
  toAirportCity: z.string().nullable(),
  toGroundTransfer: z.string().nullable(),
});

export type ResolvedAirports = z.infer<typeof airportSchema>;

const PROMPT = `You resolve the nearest commercial airport for a trip. Return only IATA codes
(three uppercase letters) when you are confident, otherwise null. If the airport is in a
different city from the place, fill the groundTransfer field with a short, honest road/rail
transfer note and say the cost is not included. Never invent a flight, fare or airline.`;

function validCode(value: string | null): string | null {
  if (!value) return null;
  const code = value.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : null;
}

/** Only called when the built-in map misses and HasData needs airport codes. */
export async function resolveAirportsWithGemini(
  from: string,
  to: string,
): Promise<ResolvedAirports | null> {
  try {
    const ai = await generateStructured({
      schema: airportSchema,
      systemPrompt: PROMPT,
      payload: { from, to },
      maxOutputTokens: 500,
    });
    return {
      ...ai.data,
      fromCode: validCode(ai.data.fromCode),
      toCode: validCode(ai.data.toCode),
    };
  } catch (error) {
    console.warn(
      "[WanderWise airport resolver]",
      error instanceof Error ? error.message : error,
    );
    return null;
  }
}
