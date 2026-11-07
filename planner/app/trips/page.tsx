import type { Metadata } from "next";

import { TripsPageClient } from "@/components/trips/TripsPageClient";
import { APP_NAME } from "@/lib/appName";

export const metadata: Metadata = {
  title: `My Trips · ${APP_NAME}`,
  description:
    "Your saved WanderWise trips, synced to your account. Sign in to open them on any device.",
};

export default function TripsPage() {
  return <TripsPageClient />;
}
