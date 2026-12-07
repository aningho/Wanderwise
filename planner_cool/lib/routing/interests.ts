export type InterestRule = {
  strong: string[];
  weak: string[];
  words: RegExp;
};

const RULES: Record<string, InterestRule> = {
  History: {
    strong: ["historical_landmark", "museum", "monument", "cultural_landmark", "historical_place"],
    weak: ["castle", "church", "place_of_worship", "hindu_temple"],
    words: /\b(fort|palace|mahal|qila|ruins?|heritage|old city|haveli|tomb|citadel|garh)\b/i,
  },
  Nature: {
    strong: ["park", "national_park", "hiking_area", "beach", "wildlife_park", "botanical_garden"],
    weak: ["lake", "garden", "nature_preserve", "scenic_spot"],
    words: /\b(lake|falls?|valley|viewpoint|view point|river|forest|hills?|peak|nature|canyon)\b/i,
  },
  Spiritual: {
    strong: ["hindu_temple", "church", "mosque", "place_of_worship", "buddhist_temple", "synagogue"],
    weak: ["shinto_shrine", "monastery"],
    words: /\b(temple|mandir|church|cathedral|mosque|masjid|shrine|aarti|ghat|monastery)\b/i,
  },
  Art: {
    strong: ["art_gallery", "museum", "art_museum"],
    weak: ["performing_arts_theater", "cultural_center"],
    words: /\b(gallery|art|craft|handicraft|theatre|theater)\b/i,
  },
  Adventure: {
    strong: ["amusement_park", "hiking_area", "water_park"],
    weak: ["national_park", "nature_preserve", "ski_resort"],
    words: /\b(trek|trekking|rafting|paraglid\w*|zip ?line|safari|adventure|camping)\b/i,
  },
  Family: {
    strong: ["zoo", "aquarium", "amusement_park"],
    weak: ["water_park", "park", "wildlife_park"],
    words: /\b(zoo|aquarium|theme park|amusement|kids?|children)\b/i,
  },
  Beaches: {
    strong: ["beach", "island"],
    weak: ["marina"],
    words: /\b(beach|coast|seafront|shore|bay|island|promenade)\b/i,
  },
  Shopping: {
    strong: ["shopping_mall", "market", "department_store", "flea_market"],
    weak: ["gift_shop", "book_store"],
    words: /\b(market|bazaar|bazar|mall|shopping|handicraft)\b/i,
  },
  Wildlife: {
    strong: ["zoo", "wildlife_park", "wildlife_refuge", "national_park"],
    weak: ["aquarium", "nature_preserve"],
    words: /\b(wildlife|sanctuary|tiger|elephant|bird|safari)\b/i,
  },
  Photography: {
    strong: ["observation_deck", "scenic_spot"],
    weak: ["mountain_peak", "lake"],
    words: /\b(viewpoint|view point|sunset|sunrise|panorama|photography|lookout)\b/i,
  },
  Architecture: {
    strong: ["historical_landmark", "cultural_landmark", "monument", "castle"],
    weak: ["place_of_worship", "bridge"],
    words: /\b(architecture|haveli|fort|palace|mahal|cathedral|basilica|tower|stepwell)\b/i,
  },
  Nightlife: {
    strong: ["bar", "pub", "night_club", "cocktail_bar"],
    weak: ["live_music_venue", "brewery"],
    words: /\b(bar|pub|club|nightlife|cocktail|brewery)\b/i,
  },
  Music: {
    strong: ["concert_hall", "performing_arts_theater", "opera_house", "live_music_venue"],
    weak: ["amphitheatre", "cultural_center"],
    words: /\b(music|concert|opera|theatre|theater|performance)\b/i,
  },
  Festivals: {
    strong: ["cultural_center", "amphitheatre", "plaza"],
    weak: ["town_square", "performing_arts_theater"],
    words: /\b(festival|mela|carnival|fair|celebration)\b/i,
  },
  Offbeat: {
    strong: ["scenic_spot", "nature_preserve"],
    weak: ["historical_place", "picnic_ground"],
    words: /\b(hidden|offbeat|secret|lesser known|quiet|remote|village)\b/i,
  },
  Food: {
    strong: ["market"],
    weak: ["flea_market", "farmers_market", "tea_store"],
    words: /\b(food|cuisine|taste|street food|thali|dish|sweets?)\b/i,
  },
  Fitness: {
    strong: ["hiking_area", "park", "gym", "fitness_center"],
    weak: ["national_park", "lake", "cycling_park"],
    words: /\b(hike|trek|walk|run|cycling|fitness|yoga)\b/i,
  },
  Gaming: {
    strong: ["amusement_park", "video_arcade"],
    weak: ["bowling_alley", "internet_cafe"],
    words: /\b(arcade|gaming|bowling|laser|vr)\b/i,
  },
};

const ALIASES: Record<string, string> = {
  history: "History",
  nature: "Nature",
  spiritual: "Spiritual",
  art: "Art",
  adventure: "Adventure",
  family: "Family",
  beaches: "Beaches",
  beach: "Beaches",
  shopping: "Shopping",
  wildlife: "Wildlife",
  photography: "Photography",
  architecture: "Architecture",
  nightlife: "Nightlife",
  music: "Music",
  festivals: "Festivals",
  offbeat: "Offbeat",
  food: "Food",
  fitness: "Fitness",
  gaming: "Gaming",
};

export const NO_INTEREST_SCORE = 0.5;
export const STRONG_MATCH = 1;
export const WEAK_MATCH = 0.5;

export function interestRulesFor(interests: string[]): InterestRule[] {
  const seen = new Set<string>();
  const rules: InterestRule[] = [];
  for (const interest of interests) {
    const key = ALIASES[interest.trim().toLowerCase()] ?? ALIASES[interest.trim()];
    if (!key || seen.has(key)) continue;
    seen.add(key);
    rules.push(RULES[key]);
  }
  return rules;
}

export function interestScoreFor(
  place: { name: string; types: string[]; primaryType?: string | null },
  interests: string[],
): number {
  const rules = interestRulesFor(interests);
  if (!rules.length) return NO_INTEREST_SCORE;

  const types = [place.primaryType, ...place.types].filter(
    (type): type is string => Boolean(type && type !== "point_of_interest" && type !== "establishment"),
  );

  let best = 0;
  for (const rule of rules) {
    if (types.some((type) => rule.strong.includes(type))) {
      best = STRONG_MATCH;
      break;
    }
    if (types.some((type) => rule.weak.includes(type))) {
      best = Math.max(best, WEAK_MATCH);
    }
    if (rule.words.test(place.name)) {
      best = Math.max(best, WEAK_MATCH);
    }
  }
  return best;
}

export const INTEREST_TYPE_TABLE = RULES;
