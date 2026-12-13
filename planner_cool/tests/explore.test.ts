import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { exploreCacheHint, normalizeExploreQuery } from "@/lib/explore/cache";
import { popularPackages } from "@/lib/explore/popular";
import {
  EXPLORE_FROM_KEY,
  EXPLORE_SCOPE_KEY,
  asExploreScope,
  readExploreFrom,
  readExploreScope,
  writeExploreFrom,
  writeExploreScope,
} from "@/lib/explore/preferences";
import {
  enforceExploreScope,
  estimateTravel,
  packageIdeasFor,
  targetsForScope,
} from "@/lib/explore/suggest";
import type { exploreModelIdeaSchema } from "@/lib/explore/schema";
import type { z } from "zod";

type ModelIdea = z.infer<typeof exploreModelIdeaSchema>;

function idea(city: string, country: string): ModelIdea {
  return {
    city,
    country,
    highlights: [`${city} old quarter`, `${city} city museum`],
    lesserKnownPick: "Neighbourhood backstreets",
    whyItFits: `A good match for the curiosity in ${city}.`,
    idealDays: 5,
    bestMonths: "Nov–Mar",
  };
}

const mixedIdeas = [
  idea("Jaipur", "India"),
  idea("Kochi", "India"),
  idea("Paris", "France"),
  idea("Bangkok", "Thailand"),
];

describe("explore cache key", () => {
  it("normalizes the query, scope and home country", () => {
    expect(normalizeExploreQuery("  Old   LIBRARIES ")).toBe("old libraries");
    expect(exploreCacheHint("  Old   LIBRARIES ", "mix", "in")).toBe(
      "explore:v1:old libraries:mix:IN",
    );
    expect(exploreCacheHint("old libraries", "india", "IN")).not.toBe(
      exploreCacheHint("old libraries", "abroad", "IN"),
    );
  });
});

describe("scope targets", () => {
  it("defines the counts", () => {
    expect(targetsForScope("mix")).toEqual({ domestic: 2, international: 2 });
    expect(targetsForScope("india")).toEqual({ domestic: 4, international: 0 });
    expect(targetsForScope("abroad")).toEqual({ domestic: 0, international: 4 });
  });
});

describe("scope enforcement", () => {
  it("returns two domestic and two international ideas for Mix", () => {
    const ideas = enforceExploreScope({
      modelIdeas: mixedIdeas,
      scope: "mix",
      homeCountry: "IN",
      fromText: "Mumbai",
    });
    expect(ideas).toHaveLength(4);
    expect(ideas.filter((item) => item.scope === "domestic")).toHaveLength(2);
    expect(ideas.filter((item) => item.scope === "international")).toHaveLength(2);
    expect(ideas.every((item) => item.countryIso2)).toBe(true);
    expect(ideas.every((item) => item.travel?.label.includes("≈"))).toBe(true);
  });

  it("returns four domestic ideas for In India, replacing wrong-scope ones", () => {
    const ideas = enforceExploreScope({
      modelIdeas: mixedIdeas,
      scope: "india",
      homeCountry: "IN",
    });
    expect(ideas).toHaveLength(4);
    expect(ideas.every((item) => item.scope === "domestic")).toBe(true);
    expect(ideas.every((item) => item.countryIso2 === "IN")).toBe(true);
    expect(ideas.some((item) => item.city === "Jaipur")).toBe(true);
  });

  it("returns four international ideas for Abroad", () => {
    const ideas = enforceExploreScope({
      modelIdeas: mixedIdeas,
      scope: "abroad",
      homeCountry: "IN",
    });
    expect(ideas).toHaveLength(4);
    expect(ideas.every((item) => item.scope === "international")).toBe(true);
    expect(ideas.every((item) => item.countryIso2 !== "IN")).toBe(true);
  });

  it("drops a wrong-scope label and refills from packages", () => {
    const ideas = enforceExploreScope({
      modelIdeas: [idea("Paris", "India"), idea("Atlantis", "Atlantis")],
      scope: "abroad",
      homeCountry: "IN",
    });
    expect(ideas).toHaveLength(4);
    expect(ideas.some((item) => item.city === "Paris")).toBe(false);
    expect(ideas.every((item) => item.scope === "international")).toBe(true);
  });

  it("fills from packages when the model is unavailable", () => {
    const domesticPackages = packageIdeasFor("IN", "domestic", 4);
    expect(domesticPackages).toHaveLength(4);
    expect(domesticPackages[0]?.packageId).toBe("manali");
    expect(domesticPackages.every((item) => item.scope === "domestic")).toBe(true);

    const ideas = enforceExploreScope({
      modelIdeas: [],
      scope: "india",
      homeCountry: "IN",
      fromText: "Mumbai",
    });
    expect(ideas).toHaveLength(4);
    expect(ideas.every((item) => item.scope === "domestic")).toBe(true);
    expect(ideas.every((item) => item.packageId)).toBe(true);
  });

  it("matches a package price to a city", () => {
    const ideas = enforceExploreScope({
      modelIdeas: [idea("Jaipur", "India")],
      scope: "india",
      homeCountry: "IN",
    });
    expect(ideas.find((item) => item.city === "Jaipur")?.packageId).toBe("rajasthan");
  });

  it("deduplicates repeated cities", () => {
    const ideas = enforceExploreScope({
      modelIdeas: [idea("Jaipur", "India"), idea("Jaipur", "India")],
      scope: "india",
      homeCountry: "IN",
    });
    expect(ideas.filter((item) => item.city === "Jaipur")).toHaveLength(1);
    expect(ideas).toHaveLength(4);
  });
});

describe("travel estimate", () => {
  it("estimates a flight from Mumbai to Paris", () => {
    const travel = estimateTravel("Mumbai", "Paris", "FR");
    expect(travel?.mode).toBe("air");
    expect(travel?.label).toContain("by air");
    expect(travel?.distanceKm).toBeGreaterThan(6_000);
  });

  it("estimates a surface trip from Mumbai to Goa", () => {
    const travel = estimateTravel("Mumbai", "Goa", "IN");
    expect(travel).not.toBeNull();
    expect(travel?.label).toMatch(/by air|by road or rail/);
  });

  it("omits the chip when either side is unknown", () => {
    expect(estimateTravel("Atlantis", "Paris", "FR")).toBeNull();
    expect(estimateTravel("Mumbai", "Nowhereville", null)).toBeNull();
    expect(estimateTravel("", "Paris", "FR")).toBeNull();
  });
});

describe("popular packages", () => {
  it("shows featured first and matches the scope", () => {
    const mix = popularPackages("mix");
    expect(mix).toHaveLength(4);
    expect(mix.slice(0, 2).every((pkg) => pkg.scope === "domestic")).toBe(true);
    expect(mix.slice(2).every((pkg) => pkg.scope === "international")).toBe(true);
    expect(mix[0]?.featured).toBe(true);

    expect(popularPackages("india")).toHaveLength(4);
    expect(popularPackages("india").every((pkg) => pkg.scope === "domestic")).toBe(true);
    expect(popularPackages("abroad")).toHaveLength(4);
    expect(popularPackages("abroad").every((pkg) => pkg.scope === "international")).toBe(true);
  });
});

describe("start city and scope persistence", () => {
  const local = new Map<string, string>();
  const session = new Map<string, string>();

  beforeEach(() => {
    local.clear();
    session.clear();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => local.get(key) ?? null,
        setItem: (key: string, value: string) => local.set(key, value),
        removeItem: (key: string) => local.delete(key),
      },
      sessionStorage: {
        getItem: (key: string) => session.get(key) ?? null,
        setItem: (key: string, value: string) => session.set(key, value),
        removeItem: (key: string) => session.delete(key),
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("persists and clears the starting city", () => {
    expect(readExploreFrom()).toBe("");
    writeExploreFrom("Mumbai");
    expect(local.get(EXPLORE_FROM_KEY)).toBe("Mumbai");
    expect(readExploreFrom()).toBe("Mumbai");
    writeExploreFrom("");
    expect(readExploreFrom()).toBe("");
  });

  it("persists the scope and rejects bad values", () => {
    expect(readExploreScope()).toBe("mix");
    writeExploreScope("abroad");
    expect(session.get(EXPLORE_SCOPE_KEY)).toBe("abroad");
    expect(readExploreScope()).toBe("abroad");
    expect(asExploreScope("nonsense")).toBe("mix");
  });
});
