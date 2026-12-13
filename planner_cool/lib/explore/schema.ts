import { z } from "zod";

export const exploreRequestSchema = z
  .object({
    q: z.string().trim().min(1, "Tell us what you are curious about").max(300),
    from: z.string().trim().max(120).optional(),
    scope: z.enum(["mix", "india", "abroad"]).default("mix"),
  })
  .strict();

export const exploreModelIdeaSchema = z.object({
  city: z.string().trim().min(1).max(80),
  country: z.string().trim().min(1).max(80),
  highlights: z.array(z.string().trim().min(1).max(120)).min(2).max(3),
  lesserKnownPick: z.string().trim().min(1).max(160),
  whyItFits: z.string().trim().min(1).max(240),
  idealDays: z.number().int().min(2).max(21),
  bestMonths: z.string().trim().min(1).max(80),
});

export const exploreModelSchema = z.object({
  ideas: z.array(exploreModelIdeaSchema).min(1).max(4),
});

export const exploreIdeaSchema = exploreModelIdeaSchema.extend({
  countryIso2: z.string().length(2).nullable(),
  scope: z.enum(["domestic", "international"]),
  packageId: z.string().optional(),
  travel: z
    .object({
      label: z.string(),
      mode: z.enum(["air", "surface"]),
      distanceKm: z.number(),
    })
    .optional(),
});

export const exploreResponseSchema = z.object({
  ideas: z.array(exploreIdeaSchema),
  homeCountry: z.string().length(2),
  scope: z.enum(["mix", "india", "abroad"]),
  generatedAt: z.string(),
  cached: z.boolean(),
  source: z.enum(["gemini", "packages"]),
});
