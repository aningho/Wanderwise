import type { Source } from "@/lib/schemas/plan";

export function dedupeSources(sources: Source[]): Source[] {
  const seen = new Set<string>();
  const result: Source[] = [];

  for (const source of sources) {
    if (!source.url || seen.has(source.url)) continue;
    seen.add(source.url);
    result.push({ title: source.title || source.url, url: source.url });
  }

  return result;
}

export function mergeSources(...groups: Source[][]): Source[] {
  return dedupeSources(groups.flat());
}
