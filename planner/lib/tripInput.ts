import { emptyTripRequest, type TripRequest } from "@/lib/schemas/tripRequest";
import { stripEmpty } from "@/lib/utils";

/**
 * The Generate button needs at least one real input.
 * Pre-filled defaults (2 travellers, Balanced pace, etc.) do not count.
 */
export function hasUserInput(request: TripRequest): boolean {
  const current = stripEmpty({ ...request, mode: undefined });
  const defaults = stripEmpty({ ...emptyTripRequest, mode: undefined });
  return JSON.stringify(current) !== JSON.stringify(defaults);
}
