import { formatINR } from "@/lib/budget";
import { inferStartDate, inferTripDays, parseDateOnly, todayISO } from "@/lib/dates";
import {
  estimateGroupTotal,
  isDestinationNear,
  normalizeStyle,
  pickStyleForBudget,
} from "@/lib/mock/cost";
import { MOCK_DESTINATIONS, type MockDestination } from "@/lib/mock/data";
import type { DiscoverResult, Recommendation, Source } from "@/lib/schemas/plan";
import type { TripRequest } from "@/lib/schemas/tripRequest";

type Score = {
  budget: number;
  time: number;
  interests: number;
  season: number;
};

function monthFor(request: TripRequest): { month: number; hasDates: boolean } {
  const start = inferStartDate(request);
  const parsed = parseDateOnly(start);
  return {
    month: parsed ? parsed.getUTCMonth() : new Date().getUTCMonth(),
    hasDates: Boolean(start),
  };
}

function seasonScore(destination: MockDestination, month: number, hasDates: boolean): number {
  if (!hasDates) return 15;
  if (destination.bestMonths.includes(month)) return 25;
  const next = (month + 1) % 12;
  const previous = (month + 11) % 12;
  if (destination.bestMonths.includes(next) || destination.bestMonths.includes(previous)) return 18;
  return 10;
}

function weatherFor(destination: MockDestination, month: number, hasDates: boolean) {
  const isBest = destination.bestMonths.includes(month);
  const next = (month + 1) % 12;
  const previous = (month + 11) % 12;
  const isShoulder =
    !isBest &&
    (destination.bestMonths.includes(next) || destination.bestMonths.includes(previous));
  const summary = isBest
    ? destination.weatherGood
    : isShoulder
      ? destination.weatherShoulder
      : destination.weatherOff;

  return {
    summary: hasDates
      ? summary
      : `No travel dates were given. General guidance: ${summary}`,
    seasonFit: hasDates
      ? isBest
        ? "Good season"
        : isShoulder
          ? "Shoulder season"
          : "Check the forecast"
      : "Dates flexible",
    sourceDate: todayISO(),
  };
}

function estimateCost(
  destination: MockDestination,
  request: TripRequest,
  days: number,
  people: number,
): {
  perPerson: number;
  total: number;
  lowTotal: number;
  highTotal: number;
  lowPerPerson: number;
  highPerPerson: number;
  near: boolean;
} {
  const near = isDestinationNear(destination, request.from);
  const midStyle = pickStyleForBudget(request, destination, days, people);
  const requestedStyle = normalizeStyle(request.budgetStyle);
  const total = estimateGroupTotal({ destination, request, days, people, style: midStyle });
  const low = estimateGroupTotal({
    destination,
    request,
    days,
    people,
    style: "Budget-friendly",
  });
  const high = estimateGroupTotal({
    destination,
    request,
    days,
    people,
    style: requestedStyle === "Luxury" ? "Luxury" : "Premium",
  });
  const lowTotal = Math.min(low, total);
  const highTotal = Math.max(high, total);

  return {
    perPerson: Math.round(total / people),
    total,
    lowTotal,
    highTotal,
    lowPerPerson: Math.round(lowTotal / people),
    highPerPerson: Math.round(highTotal / people),
    near,
  };
}

function budgetFitScore(total: number, request: TripRequest, people: number): number {
  if (!request.budget) return 18;
  const target =
    request.budgetMode === "per_person" ? request.budget * people : request.budget;
  const ratio = total / Math.max(target, 1);
  if (ratio <= 0.8) return 25;
  if (ratio <= 1) return 22;
  if (ratio <= 1.2) return 12;
  if (ratio <= 1.5) return 5;
  return 2;
}

const KEYWORD_TAGS: Array<{ words: string[]; tags: string[] }> = [
  { words: ["librar", "book", "histor", "old", "heritage", "museum"], tags: ["History", "Architecture"] },
  { words: ["scuba", "snorkel", "beach", "sea", "coast", "island"], tags: ["Beaches", "Adventure"] },
  { words: ["trek", "hike", "mountain", "adventure", "climb"], tags: ["Adventure", "Nature"] },
  { words: ["wildlife", "bird", "safari", "forest"], tags: ["Wildlife", "Nature"] },
  { words: ["food", "street", "cafe", "coffee", "eat"], tags: ["Food"] },
  { words: ["temple", "spiritual", "yoga", "meditat"], tags: ["Spiritual"] },
  { words: ["photo", "architecture", "fort", "palace"], tags: ["Photography", "Architecture", "History"] },
  { words: ["festival", "music", "nightlife", "party"], tags: ["Festivals", "Music", "Nightlife"] },
  { words: ["shop", "market", "craft"], tags: ["Shopping"] },
  { words: ["quiet", "offbeat", "hidden", "crowd"], tags: ["Offbeat"] },
  { words: ["art", "gallery", "design"], tags: ["Art", "Architecture"] },
];

function interestMatches(destination: MockDestination, request: TripRequest): string[] {
  const selected = request.interests ?? [];
  const special = `${request.specialInterests ?? ""} ${request.uniqueTrip ?? ""}`.toLowerCase();
  const inferred = new Set<string>();
  for (const entry of KEYWORD_TAGS) {
    if (entry.words.some((word) => special.includes(word))) {
      for (const tag of entry.tags) inferred.add(tag);
    }
  }

  return destination.tags.filter(
    (tag) =>
      (selected as readonly string[]).includes(tag) ||
      inferred.has(tag) ||
      (special.length > 0 && special.includes(tag.toLowerCase())),
  );
}

function buildReasons(
  destination: MockDestination,
  request: TripRequest,
  matches: string[],
  budgetScore: number,
  weather: ReturnType<typeof weatherFor>,
  total: number,
): string[] {
  const reasons: string[] = [];

  if (matches.length) {
    reasons.push(
      `Your interest in ${matches.slice(0, 2).join(" and ")} matches ${destination.name}'s ${matches[0].toLowerCase()} side.`,
    );
  } else {
    reasons.push(destination.pitch);
  }

  if (request.budget) {
    const target =
      request.budgetMode === "per_person"
        ? request.budget * (request.people ?? 1)
        : request.budget;
    if (total <= target) {
      reasons.push(
        `The estimated ${formatINR(total)} total for ${request.people ?? 1} traveller${(request.people ?? 1) === 1 ? "" : "s"} fits your ${formatINR(target)} budget.`,
      );
    } else if (budgetScore >= 12) {
      reasons.push(
        `It is close to your budget: about ${formatINR(total)} total, so small choices can bring it under ${formatINR(target)}.`,
      );
    } else {
      reasons.push(
        `It is a stretch at about ${formatINR(total)} total; we can suggest cheaper stays and transport.`,
      );
    }
  }

  if (weather.seasonFit !== "Dates flexible") {
    reasons.push(`${weather.seasonFit}: ${weather.summary}`);
  }

  if (request.extras?.offbeat && destination.tags.includes("Offbeat")) {
    reasons.push("You asked for offbeat places, and this is quieter than the usual tourist circuit.");
  }

  if (request.extras?.withKids || request.extras?.withSeniors) {
    reasons.push("The short local hops make it easier to manage with kids or older travellers.");
  }

  if (reasons.length < 2) {
    reasons.push(destination.summary);
  }

  return reasons.slice(0, 3);
}

function documentsFor(request: TripRequest): string[] {
  const documents: string[] = ["Government photo ID for hotel check-in"];
  const nationality = request.documents?.nationality ?? "India";

  if (nationality !== "India" || request.documents?.passportHolder === "Yes") {
    documents.push("Passport with at least six months of validity beyond travel");
  }
  if (nationality !== "India" || request.documents?.visaRequired === "Yes") {
    documents.push(`Check the latest visa or e-visa rules for ${nationality} nationals`);
  }
  if (request.health?.travelInsurance !== "Yes") {
    documents.push("Travel insurance covering medical care and cancellations");
  }
  return documents;
}

function assumptionsFor(request: TripRequest, days: number): string[] {
  const assumptions: string[] = [];

  if (!request.from) {
    assumptions.push(
      "No starting city was given. Travel times assume a major Indian city; add your city for a precise route.",
    );
  }
  if (!request.startDate && !request.endDate) {
    assumptions.push(
      `No travel dates were given, so seasonal guidance is general and the trip is planned for ${days} days.`,
    );
  }
  if (!request.budget) {
    assumptions.push("No budget was given, so costs use a mid-range estimate.");
  }
  if (!request.people) {
    assumptions.push("No group size was given, so the estimate assumes one traveller.");
  }
  if (!request.interests?.length && !request.specialInterests) {
    assumptions.push("No interests were selected, so these picks balance nature, food and culture.");
  }
  assumptions.push("Sample data: prices and times are estimates for testing, not live quotes.");
  return assumptions;
}

function sourcesFor(destination: MockDestination): Source[] {
  const seen = new Set<string>();
  const sources: Source[] = [];
  for (const source of destination.sources) {
    if (!seen.has(source.url)) {
      seen.add(source.url);
      sources.push(source);
    }
  }
  return sources;
}

function recommendationFor(
  destination: MockDestination,
  request: TripRequest,
  days: number,
  people: number,
  month: number,
  hasDates: boolean,
  seed: number,
  index: number,
): { recommendation: Recommendation; ranking: number; destination: MockDestination } {
  const cost = estimateCost(destination, request, days, people);
  const matches = interestMatches(destination, request);
  const weather = weatherFor(destination, month, hasDates);
  const near = cost.near;
  const travel = request.from
    ? near
      ? destination.nearTravel
      : destination.farTravel
    : {
        time: "Add your starting city for an exact time",
        bestMode: destination.defaultMode,
        notes: "This is a general estimate until we know where you are starting.",
      };
  const interestScore = !request.interests?.length && !request.specialInterests
    ? 16
    : Math.min(25, 10 + matches.length * 5);
  const unusualBonus =
    request.unusualness !== undefined && request.unusualness >= 67 && destination.tags.includes("Offbeat")
      ? 6
      : request.unusualness !== undefined && request.unusualness <= 33 && destination.tags.includes("Beaches")
        ? 3
        : 0;
  const scores: Score = {
    budget: budgetFitScore(cost.total, request, people),
    time: !request.from ? 16 : near ? 25 : days <= 2 ? 8 : 17,
    interests: Math.min(25, interestScore + unusualBonus),
    season: seasonScore(destination, month, hasDates),
  };
  const matchScore = Math.min(
    99,
    Math.max(45, scores.budget + scores.time + scores.interests + scores.season),
  );

  const ranking =
    matchScore + (((seed + index * 7) % 11) - 5) + (near ? 2 : 0);

  return {
    ranking,
    destination,
    recommendation: {
      name: destination.name,
      region: destination.region,
      country: destination.country,
      pitch: destination.pitch,
      whySuitsYou: buildReasons(destination, request, matches, scores.budget, weather, cost.total),
      estimatedCost: {
        total: { amount: cost.total, currency: "INR", kind: "estimate" },
        perPerson: { amount: cost.perPerson, currency: "INR", kind: "estimate" },
        lowTotal: { amount: cost.lowTotal, currency: "INR", kind: "estimate" },
        highTotal: { amount: cost.highTotal, currency: "INR", kind: "estimate" },
        lowPerPerson: { amount: cost.lowPerPerson, currency: "INR", kind: "estimate" },
        highPerPerson: { amount: cost.highPerPerson, currency: "INR", kind: "estimate" },
      },
      travel: {
        time: travel.time,
        bestMode: travel.bestMode,
        notes: travel.notes,
      },
      weather,
      activities: destination.attractions.map((attraction) => attraction.name).slice(0, 4),
      safetyNotes: destination.safety.slice(0, 3),
      documents: documentsFor(request),
      matchScore,
      scoreBreakdown: {
        budget: scores.budget,
        time: scores.time,
        interests: scores.interests,
        season: scores.season,
      },
      lat: destination.lat,
      lng: destination.lng,
    },
  };
}

export function generateMockDiscover(
  request: TripRequest,
  options: { exclude?: string[]; seed?: number } = {},
): DiscoverResult {
  const days = inferTripDays(request);
  const people = request.people ?? 1;
  const seed = options.seed ?? 1;
  const { month, hasDates } = monthFor(request);
  const exclude = new Set((options.exclude ?? []).map((name) => name.toLowerCase()));

  const ranked = MOCK_DESTINATIONS.filter(
    (destination) => !exclude.has(destination.name.toLowerCase()),
  )
    .map((destination, index) =>
      recommendationFor(destination, request, days, people, month, hasDates, seed, index),
    )
    .sort((a, b) => b.ranking - a.ranking)
    .slice(0, 3);

  const sources: Source[] = [];
  const seen = new Set<string>();
  for (const entry of ranked) {
    for (const source of sourcesFor(entry.destination)) {
      if (!seen.has(source.url)) {
        seen.add(source.url);
        sources.push(source);
      }
    }
  }

  return {
    recommendations: ranked.map((entry) => entry.recommendation),
    assumptions: assumptionsFor(request, days),
    sources,
    generatedAt: new Date().toISOString(),
    mock: true,
  };
}
