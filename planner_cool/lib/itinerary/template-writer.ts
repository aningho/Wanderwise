import { visitMinutesFor } from "@/lib/routing/config";
import type { PlacePoolItem } from "@/lib/places/types";

/**
 * Deterministic text for plans built without a model.
 *
 * Everything here is a statement about what we actually know: the place type,
 * the name Google returned, a visit length derived from that type, and a tip
 * that names no business. It never invents a price, hour, dish or review.
 */

const TIPS_BY_KIND: { pattern: RegExp; tip: string }[] = [
  {
    pattern: /\b(fort|palace|mahal|qila|castle|monument)\b/i,
    tip: "Go early or late: the middle of the day is hottest and busiest. Check the ticket counter rather than buying from the gate.",
  },
  {
    pattern: /\b(museum|gallery)\b/i,
    tip: "Most galleries close one day a week. Confirm the timings before travelling across town.",
  },
  {
    pattern: /\b(temple|church|mosque|shrine|aarti|monastery)\b/i,
    tip: "Dress modestly and leave shoes at the entrance. Photography rules vary, so ask before taking pictures of people.",
  },
  {
    pattern: /\b(park|garden|lake|river|beach|promenade)\b/i,
    tip: "Carry water and sun protection. Evenings are cooler and usually less crowded than mid-morning.",
  },
  {
    pattern: /\b(market|bazaar|bazar|shopping|mall)\b/i,
    tip: "Prices at markets are usually negotiable. Keep small notes handy and watch your belongings in crowds.",
  },
  {
    pattern: /\b(viewpoint|sunrise|sunset|observation)\b/i,
    tip: "Arrive 30 to 45 minutes before the real sunset or sunrise time and keep the return trip short.",
  },
];

const DEFAULT_TIP =
  "Confirm opening hours and the ticket source before you go. Ask your stay for the safest way to reach it.";

export function tipForPlace(place: { name: string; type?: string; extraKind?: string }): string {
  if (place.extraKind === "nightlife") {
    return "Entry needs ID. Legal drinking age differs by state. Keep the return trip short and use a licensed cab.";
  }
  if (place.extraKind === "sunrise") {
    return "Optional. Sunrise is early, so plan a late breakfast and a lighter morning after it.";
  }
  if (place.extraKind === "sunset") {
    return "Arrive 30 to 45 minutes before the real sunset time and keep the return trip short.";
  }
  const text = `${place.name} ${place.type ?? ""}`;
  return TIPS_BY_KIND.find((entry) => entry.pattern.test(text))?.tip ?? DEFAULT_TIP;
}

/** "{type-based sentence} at {name}. Plan about {visitMin} min." */
export function describePlace(place: {
  name: string;
  type?: string;
  extraKind?: string;
}): string {
  const minutes = visitMinutesFor({
    name: place.name,
    types: place.type ? [place.type] : [],
    extraKind: place.extraKind,
  });

  const noun = nounFor(place);
  return `${noun} at ${place.name}. Plan about ${minutes} min, plus travel.`;
}

function nounFor(place: { name: string; type?: string; extraKind?: string }): string {
  const kind = place.extraKind ?? "";
  if (kind === "nightlife") return "An easy evening stop";
  if (kind === "sunrise") return "A sunrise viewpoint";
  if (kind === "sunset") return "A sunset viewpoint";
  if (kind === "mall") return "An indoor break";
  if (kind === "market" || kind === "night_market") return "A market wander";
  if (kind === "family_night") return "A family-friendly evening";

  const type = (place.type ?? "").toLowerCase();
  if (/museum|gallery|planetarium/.test(type)) return "A museum visit";
  if (/temple|church|mosque|shrine|place_of_worship/.test(type)) return "A short temple visit";
  if (/park|garden|national_park/.test(type)) return "A walk in the green";
  if (/beach|island/.test(type)) return "Beach time";
  if (/market|shopping/.test(type)) return "Time at the market";
  if (/zoo|aquarium|amusement/.test(type)) return "A longer family stop";
  return "A sightseeing stop";
}

/** A day title and theme that name no business. */
export function dayTheme(input: {
  day: number;
  availability: "full" | "arrival" | "departure";
  destination: string;
}): { title: string; summary: string } {
  if (input.availability === "arrival") {
    return {
      title: `Arrival in ${input.destination}`,
      summary: "Settle in, then keep the first day light with a short walk and an easy meal nearby.",
    };
  }
  if (input.availability === "departure") {
    return {
      title: `Leaving ${input.destination}`,
      summary: "A quiet morning, a nearby meal, and time to reach the station or airport without rushing.",
    };
  }
  return {
    title: `Day ${input.day} in ${input.destination}`,
    summary: "A full day of sights with meals between them. Times below are estimates from your pace.",
  };
}

/** A meal label for a slot, with no invented restaurant. */
export function mealSuggestion(input: {
  slot: "breakfast" | "lunch" | "snacks" | "dinner";
  destination: string;
}): string {
  const label = {
    breakfast: "Breakfast",
    lunch: "Lunch",
    snacks: "Tea or snack",
    dinner: "Dinner",
  }[input.slot];
  return `${label} near your stay in ${input.destination}. Ask locally for a well-reviewed place.`;
}

export function templateAssumption(destination: string): string {
  return `Descriptions for ${destination} are simplified because the writing model was unavailable. The places, times and travel estimates are real; regenerate later for richer text.`;
}

export type TemplateWriter = {
  describe: typeof describePlace;
  tip: typeof tipForPlace;
  theme: typeof dayTheme;
  meal: typeof mealSuggestion;
};

export const templateWriter: TemplateWriter = {
  describe: describePlace,
  tip: tipForPlace,
  theme: dayTheme,
  meal: mealSuggestion,
};

/** Convenience for callers that hold a pool item. */
export function describePoolItem(place: PlacePoolItem): string {
  return describePlace({
    name: place.name,
    type: place.primaryType ?? place.types[0],
  });
}
