"use client";

import { useState } from "react";

import type { TravelPackage } from "@/lib/presets/packages";
import { cn } from "@/lib/utils";
import { PackageCard } from "@/components/presets/PackageCard";
import { CustomizeDrawer } from "@/components/presets/CustomizeDrawer";

export function PackageGrid({
  packages,
  className,
}: {
  packages: TravelPackage[];
  className?: string;
}) {
  const [selected, setSelected] = useState<TravelPackage | null>(null);

  return (
    <>
      <div className={cn("grid gap-4 sm:grid-cols-2 lg:grid-cols-3", className)}>
        {packages.map((pkg) => (
          <PackageCard key={pkg.id} pkg={pkg} onCustomise={setSelected} />
        ))}
      </div>
      <CustomizeDrawer
        key={selected?.id ?? "closed"}
        pkg={selected}
        onClose={() => setSelected(null)}
      />
    </>
  );
}
