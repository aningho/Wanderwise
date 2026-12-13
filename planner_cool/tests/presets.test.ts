import { describe, expect, it } from "vitest";

import { applyPresetToForm, interestsForTags } from "@/lib/presets/apply";
import {
  PACKAGES,
  featuredPackages,
  getPackage,
  packagesForScope,
} from "@/lib/presets/packages";
import { PRICING_CONFIG, priceForConfig } from "@/lib/presets/pricing";
import {
  decodeStops,
  defaultConfigForPackage,
  encodeStops,
  parsePresetSearchParams,
  presetPlannerHref,
  type PresetConfig,
} from "@/lib/presets/url";

const southKorea = getPackage("south-korea");

describe("package data", () => {
  it("has unique ids and positive indicative prices", () => {
    const ids = PACKAGES.map((pkg) => pkg.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const pkg of PACKAGES) {
      expect(pkg.startingBudgetInr).toBeGreaterThan(0);
      expect(pkg.extraDayInr).toBeGreaterThan(0);
      expect(pkg.highlights).toHaveLength(3);
      expect(pkg.gemThemes).toHaveLength(2);
      expect(pkg.tags.length).toBeGreaterThan(0);
      expect(pkg.stops.length).toBeGreaterThan(0);
    }
  });

  it("makes nights sum to one less than the base days", () => {
    for (const pkg of PACKAGES) {
      const nights = pkg.stops.reduce((sum, stop) => sum + stop.nights, 0);
      expect(nights, pkg.id).toBe(pkg.baseDays - 1);
    }
  });

  it("filters scopes and features", () => {
    expect(packagesForScope("domestic").every((pkg) => pkg.scope === "domestic")).toBe(true);
    expect(packagesForScope("international").every((pkg) => pkg.scope === "international")).toBe(
      true,
    );
    expect(featuredPackages(6).length).toBeLessThanOrEqual(6);
    expect(featuredPackages(6).some((pkg) => pkg.id === "south-korea")).toBe(true);
  });
});

describe("package pricing", () => {
  it("clamps days to the supported window", () => {
    const pkg = southKorea!;
    expect(priceForConfig(pkg, { days: 1, travellers: 2, style: "balanced" }).days).toBe(
      pkg.baseDays - 2,
    );
    expect(priceForConfig(pkg, { days: 99, travellers: 2, style: "balanced" }).days).toBe(
      pkg.baseDays + 7,
    );
  });

  it("applies style and group factors", () => {
    const pkg = southKorea!;
    const balanced = priceForConfig(pkg, { days: pkg.baseDays, travellers: 2, style: "balanced" });
    const budget = priceForConfig(pkg, { days: pkg.baseDays, travellers: 2, style: "budget" });
    const premium = priceForConfig(pkg, { days: pkg.baseDays, travellers: 2, style: "premium" });
    expect(balanced.perPerson).toBe(130_000);
    expect(budget.perPerson).toBe(104_000);
    expect(premium.perPerson).toBe(221_000);
    expect(PRICING_CONFIG.groupFactor(1)).toBe(1.25);
    expect(PRICING_CONFIG.groupFactor(2)).toBe(1);
    expect(PRICING_CONFIG.groupFactor(3)).toBe(0.97);
    expect(PRICING_CONFIG.groupFactor(8)).toBe(0.95);
  });

  it("rounds to the nearest 500 and labels the price indicative", () => {
    const pkg = southKorea!;
    const result = priceForConfig(pkg, { days: 9, travellers: 3, style: "premium" });
    expect(result.perPerson % 500).toBe(0);
    expect(result.total % 500).toBe(0);
    expect(result.label).toBe("Indicative");
    expect(result.total).toBeGreaterThan(result.perPerson);
  });

  it("charges half the extra-day rate when the trip is shortened", () => {
    const pkg = southKorea!;
    const shorter = priceForConfig(pkg, {
      days: pkg.baseDays - 1,
      travellers: 2,
      style: "balanced",
    });
    expect(shorter.perPerson).toBe(pkg.startingBudgetInr - pkg.extraDayInr * 0.5);
  });
});

describe("preset URLs", () => {
  it("round-trips a valid configuration", () => {
    const pkg = getPackage("france")!;
    const config: PresetConfig = {
      days: 10,
      travellers: 3,
      style: "premium",
      month: "September",
      stops: [
        { city: "Paris", nights: 4 },
        { city: "Lyon", nights: 2 },
        { city: "Nice", nights: 3 },
      ],
    };
    const [, query = ""] = presetPlannerHref(pkg, config).split("?");
    const parsed = parsePresetSearchParams(query);
    expect(parsed.pkg?.id).toBe("france");
    expect(parsed.config).toEqual(config);
  });

  it("ignores invalid parameters and keeps valid ones", () => {
    const parsed = parsePresetSearchParams(
      "?preset=thailand&days=nope&people=99&style=gold&stops=Bad&month=March",
    );
    expect(parsed.pkg?.id).toBe("thailand");
    expect(parsed.config).toMatchObject({
      days: getPackage("thailand")!.baseDays,
      travellers: 2,
      style: "balanced",
      month: "March",
    });
    expect(parsed.config?.stops).toEqual(getPackage("thailand")!.stops);
  });

  it("rejects unknown packages and malformed stops", () => {
    expect(parsePresetSearchParams("?preset=atlantis").pkg).toBeNull();
    expect(decodeStops("Paris:0|Lyon:2")).toBeUndefined();
    expect(decodeStops("a:1|b:1|c:1|d:1|e:1|f:1|g:1")).toBeUndefined();
    expect(encodeStops([{ city: "Paris", nights: 2 }])).toBe("Paris:2");
  });

  it("uses package defaults for a bare preset link", () => {
    const pkg = getPackage("dubai")!;
    const parsed = parsePresetSearchParams("?preset=dubai");
    expect(parsed.config).toEqual(defaultConfigForPackage(pkg));
  });
});

describe("applyPresetToForm", () => {
  it("maps the package into planner fields", () => {
    const pkg = southKorea!;
    const config = defaultConfigForPackage(pkg);
    const patch = applyPresetToForm(pkg, config);

    expect(patch.to).toBe("Seoul");
    expect(patch.stops).toEqual(pkg.stops);
    expect(patch.travelType).toBe("Round Trip");
    expect(patch.days).toBe(pkg.baseDays);
    expect(patch.people).toBe(2);
    expect(patch.budgetMode).toBe("total");
    expect(patch.budget).toBe(priceForConfig(pkg, config).total);
    expect(patch.budgetStyle).toBe("Balanced");
    expect(patch.accommodation).toEqual(["Hotel"]);
    expect(patch.pace).toBe("Balanced");
    expect((patch.interests ?? []).length).toBeLessThanOrEqual(5);
    expect(patch.from).toBeUndefined();
  });

  it("maps budget and premium styles", () => {
    const pkg = getPackage("goa")!;
    const budget = applyPresetToForm(pkg, {
      ...defaultConfigForPackage(pkg),
      style: "budget",
    });
    const premium = applyPresetToForm(pkg, {
      ...defaultConfigForPackage(pkg),
      style: "premium",
    });
    expect(budget.budgetStyle).toBe("Budget-friendly");
    expect(budget.accommodation).toEqual(["Hostel", "Budget Hotel"]);
    expect(premium.budgetStyle).toBe("Premium");
    expect(premium.accommodation).toEqual(["Resort", "Luxury"]);
  });

  it("deduplicates and caps interests from tags", () => {
    expect(interestsForTags(["food", "culture", "history", "art", "city"])).toEqual([
      "Food",
      "History",
      "Art",
      "Architecture",
    ]);
    expect(interestsForTags(["beaches", "nature", "wellness"]).length).toBe(2);
  });
});
