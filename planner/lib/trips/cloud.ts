import type { SupabaseClient, User } from "@supabase/supabase-js";

import { createClient } from "@/lib/supabase/client";
import type { TripPlan } from "@/lib/schemas/plan";
import type { TripRequest } from "@/lib/schemas/tripRequest";
import { titleForPlan } from "@/lib/utils";
import { removeGuestTrip } from "@/lib/trips/guest";
import { removeSessionTrip } from "@/lib/trips/session";
import { TripsError, type SavedTrip, type SaveTripInput } from "@/lib/trips/types";

type TripRow = {
  id: string;
  title: string;
  destination: string | null;
  request: TripRequest;
  plan: TripPlan;
  checklist: Record<string, boolean> | null;
  created_at: string;
  updated_at: string;
};

export type CloudContext = {
  supabase: SupabaseClient;
  user: User;
};

export async function getCloudContext(): Promise<CloudContext | null> {
  const supabase = createClient();
  if (!supabase) return null;

  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  return { supabase, user: data.user };
}

function mapRow(row: TripRow): SavedTrip {
  const checklist =
    row.checklist && typeof row.checklist === "object" ? row.checklist : {};

  return {
    id: row.id,
    title: row.title || titleForPlan(row.plan.destination.name, row.plan.facts.days),
    plan: { ...row.plan, id: row.id },
    request: row.request ?? {},
    checklist,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    source: "cloud",
  };
}

function checkPlanSize(plan: TripPlan): void {
  const bytes = new TextEncoder().encode(JSON.stringify(plan)).length;
  if (bytes > 1_000_000) {
    throw new TripsError("This plan is too large to save (over 1 MB).");
  }
}

export async function listCloudTrips(context: CloudContext): Promise<SavedTrip[]> {
  const { data, error } = await context.supabase
    .from("trips")
    .select("*")
    .order("updated_at", { ascending: false });

  if (error) throw new TripsError(error.message);
  return ((data ?? []) as TripRow[]).map(mapRow);
}

export async function getCloudTrip(
  context: CloudContext,
  id: string,
): Promise<SavedTrip | null> {
  const { data, error } = await context.supabase
    .from("trips")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) throw new TripsError(error.message);
  return data ? mapRow(data as TripRow) : null;
}

export async function saveCloudTrip(
  context: CloudContext,
  input: SaveTripInput,
): Promise<SavedTrip> {
  checkPlanSize(input.plan);

  const row = {
    id: input.plan.id,
    title:
      input.title?.trim() ||
      titleForPlan(input.plan.destination.name, input.plan.facts.days),
    destination: input.plan.destination.name,
    request: input.request,
    plan: input.plan,
    checklist: input.checklist ?? {},
  };

  const { data, error } = await context.supabase
    .from("trips")
    .upsert(row, { onConflict: "id" })
    .select("*")
    .single();

  if (error) throw new TripsError(error.message);

  // Cloud trips must not also stay in browser storage on shared computers.
  removeGuestTrip(input.plan.id);
  removeSessionTrip(input.plan.id);

  return mapRow(data as TripRow);
}

export async function renameCloudTrip(
  context: CloudContext,
  id: string,
  title: string,
): Promise<SavedTrip | null> {
  const clean = title.trim().slice(0, 100);
  if (!clean) return null;

  const { data, error } = await context.supabase
    .from("trips")
    .update({ title: clean })
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error) throw new TripsError(error.message);
  return data ? mapRow(data as TripRow) : null;
}

export async function deleteCloudTrip(
  context: CloudContext,
  id: string,
): Promise<boolean> {
  const { data, error } = await context.supabase
    .from("trips")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) throw new TripsError(error.message);
  return Boolean(data);
}

export async function updateCloudTripPlan(
  context: CloudContext,
  id: string,
  plan: TripPlan,
): Promise<SavedTrip | null> {
  const { data, error } = await context.supabase
    .from("trips")
    .update({ plan })
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error) throw new TripsError(error.message);
  return data ? mapRow(data as TripRow) : null;
}

export async function updateCloudChecklist(
  context: CloudContext,
  id: string,
  checklist: Record<string, boolean>,
): Promise<SavedTrip | null> {
  const { data, error } = await context.supabase
    .from("trips")
    .update({ checklist })
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error) throw new TripsError(error.message);
  return data ? mapRow(data as TripRow) : null;
}

export async function duplicateCloudTrip(
  context: CloudContext,
  id: string,
): Promise<SavedTrip | null> {
  const source = await getCloudTrip(context, id);
  if (!source) return null;

  const newId = crypto.randomUUID();
  const now = new Date().toISOString();

  return saveCloudTrip(context, {
    plan: { ...source.plan, id: newId, createdAt: now },
    request: source.request,
    checklist: { ...source.checklist },
    title: `${source.title} (copy)`.slice(0, 100),
    mock: source.mock,
  });
}
