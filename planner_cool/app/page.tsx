import type { Metadata } from "next";

import { StackedFeatures } from "@/components/home/FeatureBento";
import { Faq } from "@/components/home/Faq";
import { Hero } from "@/components/home/Hero";
import { HomeCta } from "@/components/home/HomeCta";
import { HowItWorks } from "@/components/home/HowItWorks";
import { CrossingTicker } from "@/components/home/IdeasStrip";
import { PostcardScene } from "@/components/home/PostcardScene";
import { PackageRow } from "@/components/presets/PackageRow";
import { Statement } from "@/components/home/Statement";
import { CuriosityWall } from "@/components/home/CuriosityWall";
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
      <PostcardScene />
      <PackageRow />
      <CrossingTicker />
      <Statement />
      <StackedFeatures />
      <HowItWorks />
      <CuriosityWall />
      <Faq />
      <HomeCta />
    </main>
  );
}
