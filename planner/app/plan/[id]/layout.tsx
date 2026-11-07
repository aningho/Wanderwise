import type { Metadata } from "next";

import { APP_NAME } from "@/lib/appName";

export const metadata: Metadata = {
  title: `Your trip — ${APP_NAME}`,
  description: "A personalized day-by-day itinerary with budget, safety and booking details.",
};

export default function PlanLayout({ children }: { children: React.ReactNode }) {
  return children;
}
