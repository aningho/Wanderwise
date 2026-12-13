import { transportConfig } from "@/lib/transport/config";
import { estimateLeg } from "@/lib/transport/estimator";
import { googleMapsUrl, rome2rioUrl } from "@/lib/transport/links";
import { operatorLinks } from "@/lib/transport/operators";
import { fetchDbFare } from "@/lib/transport/providers/db-rest";
import { fetchTransitousLeg } from "@/lib/transport/providers/transitous";
import type {
  IntercityLeg,
  IntercityLegInput,
  IntercityResult,
  TransportOption,
} from "@/lib/transport/types";

function fareMid(option: TransportOption): number | null {
  if (!option.fare) return null;
  return (option.fare.minInr + option.fare.maxInr) / 2;
}

export function rankOptions(options: TransportOption[]): TransportOption[] {
  if (!options.length) return [];
  const fastest = Math.min(...options.map((option) => option.durationMinutes));
  const fares = options.map(fareMid).filter((fare): fare is number => fare !== null);
  const cheapest = fares.length ? Math.min(...fares) : null;

  return [...options]
    .map((option) => {
      const timeScore = option.durationMinutes / Math.max(1, fastest);
      const fare = fareMid(option);
      const priceScore = fare !== null && cheapest !== null ? fare / Math.max(1, cheapest) : 0.5;
      return { option, score: timeScore * 0.6 + priceScore * 0.4 };
    })
    .sort((a, b) => a.score - b.score)
    .slice(0, 3)
    .map((entry) => entry.option);
}

function linksFor(input: IntercityLegInput, first: TransportOption | undefined) {
  return {
    googleMaps: first?.links.googleMaps ?? googleMapsUrl(input.from, input.to),
    rome2rio: first?.links.rome2rio ?? rome2rioUrl(input.from, input.to),
    operator: operatorLinks(input.fromCountryIso2, input.toCountryIso2),
  };
}

export async function getIntercityOptions(
  legs: IntercityLegInput[],
): Promise<IntercityResult> {
  const config = transportConfig();
  let providerRequests = 0;
  const requests = { transitous: 0, db: 0 };
  const results: IntercityLeg[] = [];

  for (const input of legs) {
    const estimated = await estimateLeg(input);
    let options = estimated.options;
    const baseLinks = linksFor(input, options[0]);

    const canUseProvider = providerRequests < config.maxRequestsPerPlan;
    if (config.transitousEnabled && canUseProvider) {
      requests.transitous += 1;
      providerRequests += 1;
      const real = await fetchTransitousLeg(input);
      if (real) {
        const existing = options.find((option) => option.mode === real.mode);
        if (existing) {
          options = options.map((option) =>
            option.mode === real.mode
              ? {
                  ...option,
                  durationMinutes: real.durationMinutes,
                  transfers: real.transfers,
                  operators: real.operators.length ? real.operators : option.operators,
                  source: "transitous",
                  checkedAt: real.checkedAt,
                }
              : option,
          );
        } else {
          options = [
            ...options,
            {
              mode: real.mode,
              durationMinutes: real.durationMinutes,
              transfers: real.transfers,
              operators: real.operators,
              fareStatus: "na",
              source: "transitous",
              links: baseLinks,
              checkedAt: real.checkedAt,
            },
          ];
        }
      }
    }

    const isGermany =
      input.fromCountryIso2?.toUpperCase() === "DE" &&
      input.toCountryIso2?.toUpperCase() === "DE";
    if (
      config.dbPrices &&
      isGermany &&
      providerRequests < config.maxRequestsPerPlan
    ) {
      requests.db += 1;
      providerRequests += 1;
      const fare = await fetchDbFare(input);
      if (fare) {
        let applied = false;
        options = options.map((option) => {
          if (applied || (option.mode !== "train" && option.mode !== "coach")) return option;
          applied = true;
          return {
            ...option,
            fare,
            fareStatus: "found",
            source: "db",
            checkedAt: new Date().toISOString(),
          };
        });
      }
    }

    const ranked = rankOptions(options);
    results.push({
      from: input.from,
      to: input.to,
      fromCoords: input.fromCoords,
      toCoords: input.toCoords,
      distanceKm: estimated.distanceKm,
      ...(input.region ? { region: input.region } : {}),
      options: ranked,
      chosenMode: ranked[0]?.mode ?? "train",
    });
  }

  return { legs: results, requests };
}
