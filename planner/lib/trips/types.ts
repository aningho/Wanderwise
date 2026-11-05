import type { TripPlan } from "@/lib/schemas/plan";
import type { TripRequest } from "@/lib/schemas/tripRequest";

export type SavedTrip = {
  id: string;
  title: string;
  plan: TripPlan;
  request: TripRequest;
  checklist: Record<string, boolean>;
  createdAt: string;
  updatedAt: string;
  mock?: boolean;
  source: "local" | "cloud" | "session";
};

export type SaveTripInput = {
  plan: TripPlan;
  request: TripRequest;
  checklist?: Record<string, boolean>;
  title?: string;
  mock?: boolean;
};

export class TripsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TripsError";
  }
}
