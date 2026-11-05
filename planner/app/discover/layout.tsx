import type { Metadata } from "next";

import { APP_NAME } from "@/lib/appName";

export const metadata: Metadata = {
  title: `Discover destinations — ${APP_NAME}`,
  description: "Three destination suggestions matched to your travel preferences.",
};

export default function DiscoverLayout({ children }: { children: React.ReactNode }) {
  return children;
}
