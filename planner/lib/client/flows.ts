import { runDiscover, runPlan, surpriseRequest } from "@/lib/client/api";
import { clearSurpriseExcludes, saveDiscoveryHandoff } from "@/lib/storage";
import { saveTrip } from "@/lib/trips";
import type { DiscoverResult } from "@/lib/schemas/plan";
import type { DestinationChoice, TripRequest } from "@/lib/schemas/tripRequest";

export async function discoverAndStore(
  request: TripRequest,
  options: { exclude?: string[]; seed?: number; signal?: AbortSignal } = {},
): Promise<DiscoverResult> {
  const result = await runDiscover(request, options);
  saveDiscoveryHandoff({ request, result });
  return result;
}

export async function generatePlanAndSave(
  request: TripRequest,
  destination?: DestinationChoice,
  signal?: AbortSignal,
): Promise<{ id: string; mock: boolean }> {
  const response = await runPlan(request, destination, request.budgetStyle, signal);
  await saveTrip({ plan: response.plan, request, mock: response.mock });
  return { id: response.plan.id, mock: response.mock };
}

export async function surpriseFlow(
  request: TripRequest,
  options: { exclude?: string[]; seed?: number; signal?: AbortSignal } = {},
): Promise<{ id: string; destination: string; mock: boolean }> {
  clearSurpriseExcludes();
  const minimal = surpriseRequest(request);
  const discovery = await runDiscover(minimal, {
    exclude: options.exclude,
    seed: options.seed,
    signal: options.signal,
  });
  const chosen = discovery.recommendations[0];
  if (!chosen) {
    throw new Error("No destination was found. Please adjust your inputs and try again.");
  }
  const planResponse = await runPlan(
    minimal,
    { name: chosen.name, region: chosen.region, country: chosen.country, pitch: chosen.pitch },
    minimal.budgetStyle,
    options.signal,
  );
  await saveTrip({ plan: planResponse.plan, request: minimal, mock: planResponse.mock });
  return { id: planResponse.plan.id, destination: chosen.name, mock: planResponse.mock };
}
