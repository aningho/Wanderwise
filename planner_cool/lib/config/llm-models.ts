/**
 * The single source of truth for which Gemini models WanderWise may use and how
 * much free-tier quota each one has.
 *
 * Every model id here was checked against the live `models.list` endpoint on
 * 9 December 2026. `gemini-3-flash` is not a stable alias; the closest model is
 * `gemini-3-flash-preview`, so that is what slot 6 uses.
 *
 * Order matters. Slot 1 is the workhorse: 15 RPM and 500 requests per day.
 * Slot 2 is the quality-escalation tier for the rare call that needs a better
 * model; routine calls must never start there. Slots 3-6 are fallbacks with a
 * small daily quota.
 *
 * Quota note: slot 5 (`gemini-3.1-flash-lite`) has far more daily capacity than
 * slots 3 and 4, even though it sits below them in the default order. Keep the
 * default order unless you have measured a reason to change it; the order is an
 * array (`LLM_MODEL_CHAIN`) precisely because this trade-off is yours.
 */

export type LlmModelLimit = {
  rpm: number;
  tpm: number;
  rpd: number;
};

export type LlmModelConfig = LlmModelLimit & {
  id: string;
  label: string;
  /**
   * The lowest thinking level this model accepts. Verified against the live API
   * on 9 December 2026: `gemini-4-hydrogen` and `gemini-3.8-flash` reject
   * MINIMAL with HTTP 400, so they start at LOW. `null` means the model does not
   * support the field at all and it is omitted from the request.
   */
  minThinking: "MINIMAL" | "LOW" | "MEDIUM" | "HIGH" | null;
};

const MODEL_CATALOG: readonly LlmModelConfig[] = [
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash Lite", rpm: 15, tpm: 250_000, rpd: 500, minThinking: "MINIMAL" },
  { id: "gemini-3.6-flash", label: "Gemini 3.6 Flash", rpm: 5, tpm: 250_000, rpd: 20, minThinking: "MINIMAL" },
  { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen", rpm: 5, tpm: 250_000, rpd: 20, minThinking: "LOW" },
  { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash", rpm: 5, tpm: 250_000, rpd: 20, minThinking: "LOW" },
  { id: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash Lite", rpm: 15, tpm: 250_000, rpd: 500, minThinking: "MINIMAL" },
  { id: "gemini-3-flash-preview", label: "Gemini 3 Flash", rpm: 5, tpm: 250_000, rpd: 20, minThinking: "MINIMAL" },
];

export const DEFAULT_MODEL_CHAIN: readonly LlmModelConfig[] = MODEL_CATALOG;
export const WORKHORSE_MODEL_ID = MODEL_CATALOG[0].id;
export const ESCALATION_MODEL_ID = MODEL_CATALOG[1].id;

type ChainEntry = {
  id?: string;
  model?: string;
  rpm?: number;
  tpm?: number;
  rpd?: number;
  minThinking?: LlmModelConfig["minThinking"];
};

function parseJson<T>(name: string): T | null {
  const raw = process.env[name];
  if (!raw || !raw.trim()) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    console.warn(`[WanderWise LLM] ${name} is not valid JSON; using the default chain.`);
    return null;
  }
}

function cloneChain(): LlmModelConfig[] {
  return MODEL_CATALOG.map((model) => ({ ...model }));
}

/**
 * The ordered fallback chain. `LLM_MODEL_CHAIN` may reorder it, drop models or
 * add new ones; `LLM_MODEL_LIMITS` may override per-model limits by id.
 */
export function llmModelChain(): LlmModelConfig[] {
  const configured = parseJson<ChainEntry[]>("LLM_MODEL_CHAIN");
  if (!configured?.length) return cloneChain();

  const limits = parseJson<Record<string, Partial<LlmModelLimit>>>("LLM_MODEL_LIMITS") ?? {};
  const known = new Map(MODEL_CATALOG.map((model) => [model.id, model]));

  const chain: LlmModelConfig[] = [];
  for (const entry of configured) {
    const id = (entry.id ?? entry.model ?? "").trim();
    if (!id) continue;
    const base = known.get(id);
    const override = limits[id] ?? {};
    chain.push({
      id,
      label: base?.label ?? id,
      rpm: Math.max(0, entry.rpm ?? override.rpm ?? base?.rpm ?? 5),
      tpm: Math.max(0, entry.tpm ?? override.tpm ?? base?.tpm ?? 250_000),
      rpd: Math.max(0, entry.rpd ?? override.rpd ?? base?.rpd ?? 20),
      // An unknown model id gets null: send no thinking config at all rather
      // than a level the model might reject with a 400.
      minThinking: entry.minThinking ?? base?.minThinking ?? null,
    });
  }

  return chain.length ? chain : cloneChain();
}

/** Where in the chain a call should start. */
export function startIndexFor(tier: "standard" | "escalate", chain: LlmModelConfig[]): number {
  if (!chain.length) return 0;
  return tier === "escalate" ? Math.min(1, chain.length - 1) : 0;
}

export function modelById(id: string, chain: LlmModelConfig[]): LlmModelConfig | null {
  return chain.find((model) => model.id === id) ?? null;
}
