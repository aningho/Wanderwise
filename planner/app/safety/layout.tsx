import type { Metadata } from "next";

import { APP_NAME } from "@/lib/appName";

export const metadata: Metadata = {
  title: `Safety & advisories · ${APP_NAME}`,
  description:
    "Check weather, advisories, health notes, local laws and emergency numbers before you travel.",
};

export default function SafetyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
