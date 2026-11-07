import type { Metadata } from "next";

import { APP_NAME } from "@/lib/appName";

export const metadata: Metadata = {
  title: `Explore ideas · ${APP_NAME}`,
  description:
    "Get three destination ideas matched to your dates, budget and interests, with costs and travel time.",
};

export default function ExploreLayout({ children }: { children: React.ReactNode }) {
  return children;
}
