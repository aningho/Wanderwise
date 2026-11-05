import type { Metadata } from "next";

import { APP_NAME } from "@/lib/appName";

export const metadata: Metadata = {
  title: `Explore by interest — ${APP_NAME}`,
  description: "Find destinations by curiosity, not a top-ten list.",
};

export default function ExploreLayout({ children }: { children: React.ReactNode }) {
  return children;
}
