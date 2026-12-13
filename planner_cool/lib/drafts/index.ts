import { getCloudContext } from "@/lib/trips/cloud";
import { presetConfigSchema, type PresetConfig } from "@/lib/presets/url";

export type PackageDraft = {
  id: string;
  presetId: string;
  title: string;
  config: PresetConfig;
  createdAt: string;
  updatedAt: string;
  source: "cloud";
};

export type SaveDraftInput = {
  presetId: string;
  title: string;
  config: PresetConfig;
};

export type UpdateDraftInput = {
  title?: string;
  config?: PresetConfig;
};

export class DraftsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DraftsError";
  }
}

export const PENDING_DRAFT_KEY = "wanderwise:pending-package-draft";

type DraftRow = {
  id: string;
  preset_id: string;
  title: string;
  config: unknown;
  created_at: string;
  updated_at: string;
};

function safeConfig(row: DraftRow): PresetConfig {
  const parsed = presetConfigSchema.safeParse(row.config);
  if (parsed.success) return parsed.data;
  return {
    days: 5,
    travellers: 2,
    style: "balanced",
    stops: [{ city: row.title, nights: 4 }],
  };
}

function mapRow(row: DraftRow): PackageDraft {
  return {
    id: row.id,
    presetId: row.preset_id,
    title: row.title,
    config: safeConfig(row),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    source: "cloud",
  };
}

export async function listDrafts(): Promise<PackageDraft[]> {
  const context = await getCloudContext();
  if (!context) return [];

  const { data, error } = await context.supabase
    .from("package_drafts")
    .select("*")
    .order("updated_at", { ascending: false });
  if (error) throw new DraftsError(error.message);
  return ((data ?? []) as DraftRow[]).map(mapRow);
}

export async function saveDraft(input: SaveDraftInput): Promise<PackageDraft> {
  const context = await getCloudContext();
  if (!context) throw new DraftsError("Sign in to save this idea.");

  const { data, error } = await context.supabase
    .from("package_drafts")
    .insert({
      preset_id: input.presetId,
      title: input.title.trim().slice(0, 120) || "Saved idea",
      config: input.config,
    })
    .select("*")
    .single();
  if (error) throw new DraftsError(error.message);
  return mapRow(data as DraftRow);
}

export async function updateDraft(
  id: string,
  patch: UpdateDraftInput,
): Promise<PackageDraft | null> {
  const context = await getCloudContext();
  if (!context) throw new DraftsError("Sign in to change this idea.");

  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.title !== undefined) row.title = patch.title.trim().slice(0, 120) || "Saved idea";
  if (patch.config !== undefined) row.config = patch.config;

  const { data, error } = await context.supabase
    .from("package_drafts")
    .update(row)
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) throw new DraftsError(error.message);
  return data ? mapRow(data as DraftRow) : null;
}

export async function deleteDraft(id: string): Promise<boolean> {
  const context = await getCloudContext();
  if (!context) throw new DraftsError("Sign in to delete this idea.");

  const { data, error } = await context.supabase
    .from("package_drafts")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) throw new DraftsError(error.message);
  return Boolean(data);
}

export function queueDraft(input: SaveDraftInput): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(PENDING_DRAFT_KEY, JSON.stringify(input));
  } catch {
    return;
  }
}

export async function flushPendingDraft(): Promise<PackageDraft | null> {
  if (typeof window === "undefined") return null;
  let pending: SaveDraftInput | null = null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_DRAFT_KEY);
    pending = raw ? (JSON.parse(raw) as SaveDraftInput) : null;
  } catch {
    pending = null;
  }
  if (!pending) return null;

  const context = await getCloudContext();
  if (!context) return null;

  const saved = await saveDraft(pending);
  try {
    window.sessionStorage.removeItem(PENDING_DRAFT_KEY);
  } catch {
    return saved;
  }
  return saved;
}
