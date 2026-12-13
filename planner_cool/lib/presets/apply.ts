import { ALL_INTERESTS } from "@/lib/constants";
import type { TripRequest } from "@/lib/schemas/tripRequest";
import type { TravelPackage } from "@/lib/presets/packages";
import {
  accommodationForStyle,
  budgetStyleForPackage,
  priceForConfig,
} from "@/lib/presets/pricing";
import type { PresetConfig } from "@/lib/presets/url";

const INTEREST_FOR_TAG: Record<string, (typeof ALL_INTERESTS)[number]> = {
  city: "Architecture",
  desert: "Nature",
  shopping: "Shopping",
  beaches: "Beaches",
  food: "Food",
  nightlife: "Nightlife",
  culture: "History",
  nature: "Nature",
  wellness: "Nature",
  mountains: "Adventure",
  "scenic rail": "Photography",
  art: "Art",
  history: "History",
  heritage: "History",
  forts: "History",
  adventure: "Adventure",
  spiritual: "Spiritual",
  tea: "Nature",
  diving: "Adventure",
  relaxation: "Nature",
  backwaters: "Nature",
  scenic: "Photography",
};

export function interestsForTags(tags: string[]): string[] {
  const interests: string[] = [];
  for (const tag of tags) {
    const interest = INTEREST_FOR_TAG[tag.toLowerCase()];
    if (interest && !interests.includes(interest)) interests.push(interest);
  }
  return interests.slice(0, 5);
}

export function applyPresetToForm(
  pkg: TravelPackage,
  config: PresetConfig,
): Partial<TripRequest> {
  const priced = priceForConfig(pkg, {
    days: config.days,
    travellers: config.travellers,
    style: config.style,
    stops: config.stops,
  });
  const stops = config.stops.length ? config.stops : pkg.stops;
  const mainStop = stops[0]?.city ?? pkg.name;

  return {
    to: mainStop,
    stops,
    travelType: "Round Trip",
    days: priced.days,
    people: priced.travellers,
    budget: priced.total,
    budgetMode: "total",
    budgetStyle: budgetStyleForPackage(config.style),
    accommodation: accommodationForStyle(config.style) as TripRequest["accommodation"],
    interests: interestsForTags(pkg.tags) as TripRequest["interests"],
    pace: "Balanced",
    discoveryMode: "balanced",
    allowDifferentArrivalDeparture: true,
    bestOrder: true,
  };
}
