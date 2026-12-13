import type { z } from "zod";

import {
  distanceKm,
  findAirportsByCity,
  homeAirportFromText,
} from "@/lib/geo/airports";
import {
  COUNTRIES,
  countryByIso2,
  findCountry,
  normalizeGeoText,
} from "@/lib/geo/countries";
import type { exploreModelIdeaSchema } from "@/lib/explore/schema";
import type {
  ExploreIdea,
  ExploreIdeaScope,
  ExploreScope,
  ExploreTravelChip,
} from "@/lib/explore/types";
import { PACKAGES, type TravelPackage } from "@/lib/presets/packages";

type ModelIdea = z.infer<typeof exploreModelIdeaSchema>;

export type ScopeTargets = { domestic: number; international: number };

export function targetsForScope(scope: ExploreScope): ScopeTargets {
  if (scope === "india") return { domestic: 4, international: 0 };
  if (scope === "abroad") return { domestic: 0, international: 4 };
  return { domestic: 2, international: 2 };
}

function scopeFor(iso2: string, homeCountry: string): ExploreIdeaScope {
  return iso2 === homeCountry.trim().toUpperCase() ? "domestic" : "international";
}

function withCountry(idea: ModelIdea, homeCountry: string): ExploreIdea | null {
  const iso2 = findCountry(idea.country)?.iso2 ?? findCountry(idea.city)?.iso2 ?? null;
  if (!iso2) return null;
  return {
    ...idea,
    countryIso2: iso2,
    scope: scopeFor(iso2, homeCountry),
  };
}

function formatTravelHours(hours: number): string {
  const minutes = Math.max(15, Math.round((hours * 60) / 15) * 15);
  const wholeHours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!wholeHours) return `${rest} m`;
  return rest ? `${wholeHours} h ${rest} m` : `${wholeHours} h`;
}

export function estimateTravel(
  fromText: string | null | undefined,
  destinationCity: string,
  destinationCountryIso2?: string | null,
): ExploreTravelChip | null {
  if (!fromText) return null;
  const home = homeAirportFromText(fromText);
  if (!home) return null;

  const destination =
    findAirportsByCity(destinationCity, destinationCountryIso2)[0] ??
    findAirportsByCity(destinationCity)[0] ??
    null;
  if (!destination) return null;

  const km = distanceKm(home, destination);
  if (km < 400) {
    return {
      label: `≈ ${formatTravelHours((km * 1.3) / 60)} by road or rail`,
      mode: "surface",
      distanceKm: Math.round(km),
    };
  }

  return {
    label: `≈ ${formatTravelHours(km / 800 + 1.5)} by air`,
    mode: "air",
    distanceKm: Math.round(km),
  };
}

function packageIdForCity(city: string, countryIso2: string | null): string | undefined {
  const normalized = normalizeGeoText(city);
  const matches = PACKAGES.filter((pkg) =>
    pkg.stops.some((stop) => {
      const stopName = normalizeGeoText(stop.city);
      return (
        stopName === normalized ||
        stopName.includes(normalized) ||
        normalized.includes(stopName)
      );
    }),
  );
  return (
    matches.find((pkg) => !countryIso2 || pkg.countryIso2 === countryIso2)?.id ??
    matches[0]?.id
  );
}

function ideaFromPackageStop(
  pkg: TravelPackage,
  stop: { city: string; nights: number },
  homeCountry: string,
): ExploreIdea {
  const country = countryByIso2(pkg.countryIso2);
  return {
    city: stop.city,
    country: country?.name ?? pkg.name,
    countryIso2: pkg.countryIso2,
    scope: scopeFor(pkg.countryIso2, homeCountry),
    highlights: pkg.highlights.slice(0, 2),
    lesserKnownPick: pkg.gemThemes[0],
    whyItFits: `A ${pkg.tagline.toLowerCase()} route, with ${pkg.bestMonths} usually the best window.`,
    idealDays: Math.max(2, pkg.baseDays),
    bestMonths: pkg.bestMonths,
    packageId: pkg.id,
  };
}

export function packageIdeasFor(
  homeCountry: string,
  target: ExploreIdeaScope,
  limit: number,
): ExploreIdea[] {
  const home = homeCountry.trim().toUpperCase();
  const packages = [...PACKAGES]
    .filter((pkg) => (pkg.countryIso2 === home ? "domestic" : "international") === target)
    .sort((a, b) => Number(b.featured) - Number(a.featured));

  const ideas: ExploreIdea[] = [];
  for (const pkg of packages) {
    for (const stop of pkg.stops) {
      if (ideas.length >= limit) return ideas;
      ideas.push(ideaFromPackageStop(pkg, stop, home));
    }
  }
  return ideas;
}

function countryIdeasFor(
  homeCountry: string,
  target: ExploreIdeaScope,
  limit: number,
  used: Set<string>,
): ExploreIdea[] {
  const home = homeCountry.trim().toUpperCase();
  const ideas: ExploreIdea[] = [];
  const countries = COUNTRIES.filter((country) =>
    target === "domestic" ? country.iso2 === home : country.iso2 !== home,
  );

  for (const country of countries) {
    for (const city of country.cities ?? []) {
      if (ideas.length >= limit) return ideas;
      if (used.has(normalizeGeoText(city))) continue;
      ideas.push({
        city,
        country: country.name,
        countryIso2: country.iso2,
        scope: target,
        highlights: ["City walks", "Local food markets"],
        lesserKnownPick: "Neighbourhood backstreets",
        whyItFits:
          target === "domestic"
            ? `A short break inside ${country.name}, close to home.`
            : `A change of scene in ${country.name}.`,
        idealDays: 5,
        bestMonths: "Check local seasons",
      });
    }
  }
  return ideas;
}

function interleave(domestic: ExploreIdea[], international: ExploreIdea[]): ExploreIdea[] {
  const ideas: ExploreIdea[] = [];
  const max = Math.max(domestic.length, international.length);
  for (let index = 0; index < max; index += 1) {
    if (domestic[index]) ideas.push(domestic[index]);
    if (international[index]) ideas.push(international[index]);
  }
  return ideas;
}

export function enforceExploreScope(input: {
  modelIdeas: ModelIdea[];
  scope: ExploreScope;
  homeCountry: string;
  fromText?: string;
}): ExploreIdea[] {
  const home = input.homeCountry.trim().toUpperCase();
  const targets = targetsForScope(input.scope);
  const used = new Set<string>();
  const domestic: ExploreIdea[] = [];
  const international: ExploreIdea[] = [];

  for (const raw of input.modelIdeas) {
    const idea = withCountry(raw, home);
    if (!idea) continue;
    if (idea.scope === "domestic" && targets.domestic === 0) continue;
    if (idea.scope === "international" && targets.international === 0) continue;
    const key = normalizeGeoText(idea.city);
    if (!key || used.has(key)) continue;
    used.add(key);
    if (idea.scope === "domestic") domestic.push(idea);
    else international.push(idea);
  }

  const takeDomestic = domestic.slice(0, targets.domestic);
  const takeInternational = international.slice(0, targets.international);

  function fillIdeas(
    target: ExploreIdeaScope,
    count: number,
    existing: Set<string>,
  ): ExploreIdea[] {
    const packages = packageIdeasFor(home, target, count);
    const packageCities = packages.map((idea) => normalizeGeoText(idea.city));
    const countries = countryIdeasFor(home, target, count, new Set([...existing, ...packageCities]));
    const seen = new Set(existing);
    return [...packages, ...countries].filter((idea) => {
      const key = normalizeGeoText(idea.city);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, count);
  }

  if (takeDomestic.length < targets.domestic) {
    const fill = fillIdeas("domestic", targets.domestic - takeDomestic.length, used);
    for (const idea of fill) {
      used.add(normalizeGeoText(idea.city));
      takeDomestic.push(idea);
    }
  }

  if (takeInternational.length < targets.international) {
    const fill = fillIdeas(
      "international",
      targets.international - takeInternational.length,
      used,
    );
    for (const idea of fill) {
      used.add(normalizeGeoText(idea.city));
      takeInternational.push(idea);
    }
  }

  const ordered =
    input.scope === "mix"
      ? interleave(takeDomestic, takeInternational)
      : [...takeDomestic, ...takeInternational];

  return ordered.map((idea) => {
    const travel = estimateTravel(input.fromText, idea.city, idea.countryIso2);
    const packageId = idea.packageId ?? packageIdForCity(idea.city, idea.countryIso2);
    return {
      ...idea,
      ...(packageId ? { packageId } : {}),
      ...(travel ? { travel } : {}),
    };
  });
}
