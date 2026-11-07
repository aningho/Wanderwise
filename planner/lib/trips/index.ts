import type { TripPlan } from "@/lib/schemas/plan";
import {
  deleteCloudTrip,
  duplicateCloudTrip,
  getCloudContext,
  getCloudTrip,
  listCloudTrips,
  renameCloudTrip,
  saveCloudTrip,
  updateCloudChecklist,
  updateCloudTripPlan,
} from "@/lib/trips/cloud";
import {
  deleteGuestTrip,
  duplicateGuestTrip,
  getGuestTrip,
  listGuestTrips,
  removeGuestTrip,
  renameGuestTrip,
  saveGuestTrip,
  updateGuestChecklist,
  updateGuestTripPlan,
} from "@/lib/trips/guest";
import type { SavedTrip, SaveTripInput } from "@/lib/trips/types";

export type { SavedTrip, SaveTripInput } from "@/lib/trips/types";
export { guestTripCount, listGuestTrips } from "@/lib/trips/guest";

export async function listTrips(): Promise<SavedTrip[]> {
  const context = await getCloudContext();
  if (context) return listCloudTrips(context);
  return listGuestTrips();
}

export async function getTrip(id: string): Promise<SavedTrip | null> {
  const context = await getCloudContext();
  if (context) {
    const cloudTrip = await getCloudTrip(context, id);
    if (cloudTrip) return cloudTrip;
  }
  // A plan generated as a guest can still be viewed before it is imported.
  return getGuestTrip(id);
}

export async function saveTrip(input: SaveTripInput): Promise<SavedTrip> {
  const context = await getCloudContext();
  if (context) return saveCloudTrip(context, input);
  return saveGuestTrip(input);
}

export async function renameTrip(id: string, title: string): Promise<SavedTrip | null> {
  const context = await getCloudContext();
  if (context) {
    const updated = await renameCloudTrip(context, id, title);
    if (updated) return updated;
  }
  return renameGuestTrip(id, title);
}

export async function duplicateTrip(id: string): Promise<SavedTrip | null> {
  const context = await getCloudContext();
  if (context) {
    const duplicate = await duplicateCloudTrip(context, id);
    if (duplicate) return duplicate;
  }
  return duplicateGuestTrip(id);
}

export async function deleteTrip(id: string): Promise<void> {
  const context = await getCloudContext();
  if (context) {
    const deleted = await deleteCloudTrip(context, id);
    if (deleted) return;
  }
  deleteGuestTrip(id);
}

export async function updateChecklist(
  id: string,
  checklist: Record<string, boolean>,
): Promise<SavedTrip | null> {
  const context = await getCloudContext();
  if (context) {
    const updated = await updateCloudChecklist(context, id, checklist);
    if (updated) return updated;
  }
  return updateGuestChecklist(id, checklist);
}

export async function updateTripPlan(
  id: string,
  plan: TripPlan,
): Promise<SavedTrip | null> {
  const context = await getCloudContext();
  if (context) {
    const updated = await updateCloudTripPlan(context, id, plan);
    if (updated) return updated;
  }
  return updateGuestTripPlan(id, plan);
}

export async function importGuestTrips(): Promise<{
  imported: number;
  failed: number;
}> {
  const context = await getCloudContext();
  if (!context) return { imported: 0, failed: 0 };

  const localTrips = listGuestTrips();
  let imported = 0;
  let failed = 0;

  for (const trip of localTrips) {
    try {
      await saveCloudTrip(context, {
        plan: trip.plan,
        request: trip.request,
        checklist: trip.checklist,
        title: trip.title,
        mock: trip.mock,
      });
      removeGuestTrip(trip.id);
      imported += 1;
    } catch {
      failed += 1;
    }
  }

  return { imported, failed };
}
