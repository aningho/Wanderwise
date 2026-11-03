"use client";

import dynamic from "next/dynamic";

const TripsPageClient = dynamic(
  () => import("@/components/trips/TripsPageClient").then((mod) => mod.TripsPageClient),
  {
    ssr: false,
    loading: () => (
      <main className="mx-auto max-w-5xl px-4 py-16">
        <div className="glass h-64 animate-pulse" aria-label="Loading saved trips" />
      </main>
    ),
  },
);

export default function TripsPage() {
  return <TripsPageClient />;
}
