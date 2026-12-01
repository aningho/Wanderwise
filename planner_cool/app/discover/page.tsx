"use client";

import dynamic from "next/dynamic";

const DiscoverPageClient = dynamic(
  () => import("@/components/discover/DiscoverPageClient").then((mod) => mod.DiscoverPageClient),
  {
    ssr: false,
    loading: () => (
      <main className="mx-auto max-w-4xl px-4 py-16">
        <div className="glass h-64 overflow-hidden p-4" aria-label="Loading destination suggestions">
          <div className="shimmer h-full rounded-xl bg-accent-soft/70" />
        </div>
      </main>
    ),
  },
);

export default function DiscoverPage() {
  return <DiscoverPageClient />;
}
