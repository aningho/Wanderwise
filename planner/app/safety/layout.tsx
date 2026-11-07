import type { Metadata } from "next";

import { APP_NAME } from "@/lib/appName";

export const metadata: Metadata = {
  title: `Safety & advisories — ${APP_NAME}`,
  description: "Travel safety guidance, emergency numbers and destination checks.",
};

export default function SafetyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
