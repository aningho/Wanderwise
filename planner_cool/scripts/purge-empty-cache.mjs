import { createClient } from "@supabase/supabase-js";

/**
 * One-off cleanup for the empty enrichment entries that the all-or-nothing
 * schema allowed to be cached for 48 hours.
 *
 * A row is bad when every section is empty, or when it is not even shaped like
 * the combined answer. Run it once after deploying the per-section validation;
 * `PROMPT_VERSION` has also changed, so new entries never collide with these.
 *
 *   node --experimental-strip-types scripts/purge-empty-cache.ts
 *
 * It uses the service role key, so it must run somewhere trusted.
 */

function isEmptyCombined(value: unknown): boolean {
  if (!value || typeof value !== "object") return true;
  const row = value as Record<string, unknown>;
  const hotels = row.hotels as { options?: unknown[] } | undefined;
  const transport = row.transport as { options?: unknown[] } | undefined;
  const food = row.food as { days?: unknown[]; mustTry?: unknown[] } | undefined;

  const hotelCount = hotels?.options?.length ?? 0;
  const transportCount = transport?.options?.length ?? 0;
  const foodCount = (food?.days?.length ?? 0) + (food?.mustTry?.length ?? 0);
  return hotelCount + transportCount + foodCount === 0;
}

async function main(): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
    process.exit(1);
  }

  const client = createClient(url, key, { auth: { persistSession: false } });
  let from = 0;
  const pageSize = 100;
  let removed = 0;
  let scanned = 0;

  for (;;) {
    const { data, error } = await client
      .from("llm_cache")
      .select("key, task, response")
      .eq("task", "enrichment")
      .range(from, from + pageSize - 1);

    if (error) {
      console.error("read failed:", error.message);
      process.exit(1);
    }
    if (!data?.length) break;

    const stale = data
      .filter((row) => isEmptyCombined((row as { response: unknown }).response))
      .map((row) => (row as { key: string }).key);

    scanned += data.length;
    if (stale.length) {
      const { error: deleteError } = await client.from("llm_cache").delete().in("key", stale);
      if (deleteError) {
        console.error("delete failed:", deleteError.message);
        process.exit(1);
      }
      removed += stale.length;
    }
    if (data.length < pageSize) break;
    from += pageSize;
  }

  console.log(`scanned ${scanned} enrichment rows, removed ${removed} empty entries.`);
}

void main();
