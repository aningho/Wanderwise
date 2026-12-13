import { PACKAGES, type TravelPackage } from "@/lib/presets/packages";
import type { ExploreScope } from "@/lib/explore/types";

function featuredFirst(list: TravelPackage[]): TravelPackage[] {
  return [...list].sort((a, b) => Number(b.featured) - Number(a.featured));
}

export function popularPackages(scope: ExploreScope): TravelPackage[] {
  const domestic = featuredFirst(PACKAGES.filter((pkg) => pkg.scope === "domestic"));
  const international = featuredFirst(PACKAGES.filter((pkg) => pkg.scope === "international"));
  if (scope === "india") return domestic.slice(0, 4);
  if (scope === "abroad") return international.slice(0, 4);
  return [...domestic.slice(0, 2), ...international.slice(0, 2)];
}
