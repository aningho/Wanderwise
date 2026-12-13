import type { Source } from "@/lib/schemas/plan";
import { safeHttpUrl } from "@/lib/format";
import { isTavilyConfigured, searchTavily, type TavilyResult } from "@/lib/search/tavily";

export const ENTRY_FALLBACK =
  "Check the official embassy or e-visa website for current requirements.";

export type EntryNote = {
  note: string;
  source: Source | null;
  checkedAt: string;
  tavilyCalls: number;
};

const OFFICIAL_HINT = /(^|\.)gov(\.|$)|embassy|mofa|mfa\.|evisa|immigration|consulate/i;

function officialFirst(results: TavilyResult[]): TavilyResult | null {
  return (
    results.find((result) => {
      try {
        return OFFICIAL_HINT.test(new URL(result.url).hostname);
      } catch {
        return false;
      }
    }) ??
    results[0] ??
    null
  );
}

export async function visaNoteFor(input: {
  countryName: string;
  nationality?: string | null;
  foreign: boolean;
}): Promise<EntryNote> {
  const checkedAt = new Date().toISOString().slice(0, 10);
  if (!input.foreign) {
    return { note: "", source: null, checkedAt, tavilyCalls: 0 };
  }
  if (!isTavilyConfigured()) {
    return { note: ENTRY_FALLBACK, source: null, checkedAt, tavilyCalls: 0 };
  }

  const citizen =
    input.nationality && input.nationality !== "India"
      ? `${input.nationality} citizens`
      : "Indian citizens";
  const query = `${input.countryName} tourist visa requirements for ${citizen}`;

  try {
    const research = await searchTavily([query], {
      maxResults: 5,
      timeoutMs: 8_000,
    });
    const chosen = officialFirst(research.results);
    if (!chosen) {
      return { note: ENTRY_FALLBACK, source: null, checkedAt, tavilyCalls: 1 };
    }
    const url = safeHttpUrl(chosen.url);
    const snippet = chosen.content.replace(/\s+/g, " ").trim().slice(0, 280);
    const note = `${chosen.title || input.countryName}: ${snippet}${snippet ? " " : ""}Source checked ${checkedAt}. Confirm the current rules with the embassy or e-visa site.`;
    return {
      note,
      source: url ? { title: chosen.title || `${input.countryName} entry requirements`, url } : null,
      checkedAt,
      tavilyCalls: 1,
    };
  } catch {
    return { note: ENTRY_FALLBACK, source: null, checkedAt, tavilyCalls: 1 };
  }
}

export function passportReminder(): { item: string; required: boolean; note: string } {
  return {
    item: "Passport valid for at least 6 months",
    required: true,
    note: "Check the passport validity rule for your nationality and destination before booking.",
  };
}
