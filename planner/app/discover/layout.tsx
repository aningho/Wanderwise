import type { Metadata } from "next";

import { APP_NAME } from "@/lib/appName";

export const metadata: Metadata = {
  title: `Discover destinations · ${APP_NAME}`,
  description:
    "Compare three destination recommendations with costs, travel time, weather and reasons they suit you.",
};

export default function DiscoverLayout({ children }: { children: React.ReactNode }) {
  return children;
}
