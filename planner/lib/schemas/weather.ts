import { z } from "zod";

/**
 * Weather is "best known" data. A value we could not verify stays null rather
 * than being guessed, and `typical` tells the UI whether a day describes this
 * exact trip (live forecast) or a seasonal pattern (typical weather).
 */

const nullableNumber = z.number().nullable();
const nullableText = z.string().nullable();

export const weatherSourceSchema = z.enum(["Open-Meteo", "search"]);

export const dailyWeatherSchema = z.object({
  /** YYYY-MM-DD, the calendar day the numbers describe. */
  date: z.string(),
  /** WMO weather interpretation code. Null when the provider omitted it. */
  weatherCode: nullableNumber,
  summary: z.string(),
  highC: nullableNumber,
  lowC: nullableNumber,
  /** Chance of rain in percent (0-100). */
  rainChance: nullableNumber,
  /** Local time from the provider (e.g. "2026-03-04T06:41"), null when unknown. */
  sunrise: nullableText,
  sunset: nullableText,
  /** True when the values are seasonal/typical averages instead of a forecast. */
  typical: z.boolean(),
  source: weatherSourceSchema,
  checkedAt: z.string(),
});

export type WeatherSource = z.infer<typeof weatherSourceSchema>;
export type DailyWeather = z.infer<typeof dailyWeatherSchema>;

export const weatherResultSchema = z.object({
  days: z.array(dailyWeatherSchema),
  location: z.string(),
  lat: nullableNumber,
  lng: nullableNumber,
  source: weatherSourceSchema,
  checkedAt: z.string(),
  note: nullableText,
  typical: z.boolean(),
});

export type WeatherResult = z.infer<typeof weatherResultSchema>;
