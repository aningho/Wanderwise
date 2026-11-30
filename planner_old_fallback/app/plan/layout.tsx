import type { Metadata } from "next";

import { APP_NAME } from "@/lib/appName";

export const metadata: Metadata = {
  title: `Your trip · ${APP_NAME}`,
  description:
    "Your day-by-day WanderWise itinerary with budget, safety notes, map and booking links.",
};

export default function PlanLayout({ children }: { children: React.ReactNode }) {
  return children;
}
