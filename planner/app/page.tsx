import type { Metadata } from "next";

import { FeatureBento } from "@/components/home/FeatureBento";
import { Hero } from "@/components/home/Hero";
import { HomeCta } from "@/components/home/HomeCta";
import { HowItWorks } from "@/components/home/HowItWorks";
import { IdeasStrip } from "@/components/home/IdeasStrip";
import { APP_NAME } from "@/lib/appName";

export const metadata: Metadata = {
  title: `${APP_NAME} — plan your perfect journey`,
  description:
    "An AI travel planner that turns a few preferences into a realistic, safety-aware day-by-day trip.",
};

export default function HomePage() {
  return (
    <main>
      <Hero />
      <IdeasStrip />
      <FeatureBento />
      <HowItWorks />
      <HomeCta />
    </main>
  );
}
