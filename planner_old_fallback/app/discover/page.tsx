"use client";

import dynamic from "next/dynamic";

const DiscoverPageClient = dynamic(
  () => import("@/components/discover/DiscoverPageClient").then((mod) => mod.DiscoverPageClient),
  {
    ssr: false,
    loading: () => (
      <main className="mx-auto max-w-4xl px-4 py-16">
        <div className="glass h-64 animate-pulse" aria-label="Loading destination suggestions" />
      </main>
    ),
  },
);

export default function DiscoverPage() {
  return <DiscoverPageClient />;
}
