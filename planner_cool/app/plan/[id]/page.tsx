"use client";

import dynamic from "next/dynamic";
import { useParams } from "next/navigation";

const PlanPageClient = dynamic(
  () => import("@/components/plan/PlanPageClient").then((mod) => mod.PlanPageClient),
  {
    ssr: false,
    loading: () => (
      <main className="mx-auto max-w-5xl px-4 py-16">
        <div className="glass h-72 overflow-hidden p-4" aria-label="Loading trip plan">
          <div className="shimmer h-full rounded-xl bg-accent-soft/70" />
        </div>
      </main>
    ),
  },
);

export default function PlanPage() {
  const params = useParams();
  const raw = params?.id;
  const id = Array.isArray(raw) ? raw[0] : raw ?? "";

  return <PlanPageClient key={id} id={id} />;
}
