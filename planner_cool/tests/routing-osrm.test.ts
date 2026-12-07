import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { routingConfig } from "@/lib/routing/config";
import {
  cacheKeyFor,
  getTravelMatrix,
  osrmTableUrl,
  resetRoutingCache,
  routingCacheSize,
} from "@/lib/routing/osrm-client";

const config = { ...routingConfig(), osrmTimeoutMs: 50, cacheSeconds: 60 };

const coordinates = [
  { lat: 26.9124, lng: 75.7873 },
  { lat: 26.9239, lng: 75.8267 },
];

function jsonResponse(payload: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  } as Response;
}

function durations(seconds: number): Response {
  return jsonResponse({
    code: "Ok",
    durations: [
      [0, seconds],
      [seconds, 0],
    ],
  });
}

describe("OSRM URL", () => {
  it("puts longitude before latitude and separates points with semicolons", () => {
    const url = osrmTableUrl({
      baseUrl: "https://router.project-osrm.org",
      profile: "driving",
      coordinates,
    });
    expect(url).toBe(
      "https://router.project-osrm.org/table/v1/driving/75.7873,26.9124;75.8267,26.9239?annotations=duration",
    );
    const [lon, lat] = url.split("/driving/")[1].split(";")[0].split(",").map(Number);
    expect(lon).toBeCloseTo(75.7873, 4);
    expect(lat).toBeCloseTo(26.9124, 4);
  });

  it("keys the cache by sorted ids and profile", () => {
    expect(cacheKeyFor(["b", "a"], "driving")).toBe(cacheKeyFor(["a", "b"], "driving"));
    expect(cacheKeyFor(["a"], "driving")).not.toBe(cacheKeyFor(["a"], "walking"));
  });
});

describe("OSRM client", () => {
  beforeEach(() => {
    resetRoutingCache();
  });

  afterEach(() => {
    resetRoutingCache();
  });

  it("skips the network for a single place", async () => {
    const fetchImpl = vi.fn();
    const result = await getTravelMatrix({
      ids: ["a"],
      coordinates: [coordinates[0]],
      config,
      fetchImpl,
    });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(result.reason).toBe("skip");
    expect(result.matrix.size).toBe(1);
  });

  it("does not retry a 429 and falls back to estimates", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ code: "TooBig" }, 429));
    const result = await getTravelMatrix({ ids: ["a", "b"], coordinates, config, fetchImpl });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(result.matrix.source).toBe("estimate");
    expect(result.reason).toBe("rate_limited");
  });

  it("retries a 5xx once", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, 503))
      .mockResolvedValueOnce(durations(600));
    const result = await getTravelMatrix({ ids: ["a", "b"], coordinates, config, fetchImpl });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(result.matrix.source).toBe("osrm");
  });

  it("does not retry a 4xx", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ code: "InvalidUrl" }, 400));
    const result = await getTravelMatrix({ ids: ["a", "b"], coordinates, config, fetchImpl });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(result.matrix.source).toBe("estimate");
  });

  it("falls back on a network error after one retry", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error("offline"));
    const result = await getTravelMatrix({ ids: ["a", "b"], coordinates, config, fetchImpl });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(result.matrix.source).toBe("estimate");
    expect(result.reason).toBe("error");
  });

  it("falls back on a timeout", async () => {
    const fetchImpl = vi.fn().mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => reject(new Error("TimeoutError")));
        }),
    );
    const result = await getTravelMatrix({
      ids: ["a", "b"],
      coordinates,
      config: { ...config, osrmTimeoutMs: 20 },
      fetchImpl: fetchImpl as unknown as (url: string, init: RequestInit) => Promise<Response>,
    });
    expect(result.matrix.source).toBe("estimate");
  });

  it("coalesces two identical in-flight requests", async () => {
    let release: (value: Response) => void = () => undefined;
    const fetchImpl = vi.fn().mockImplementation(
      () => new Promise<Response>((resolve) => {
        release = resolve;
      }),
    );

    const first = getTravelMatrix({ ids: ["a", "b"], coordinates, config, fetchImpl });
    const second = getTravelMatrix({ ids: ["b", "a"], coordinates, config, fetchImpl });
    await new Promise((resolve) => setTimeout(resolve, 10));
    release(durations(600));
    const [one, two] = await Promise.all([first, second]);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(two.reason).toBe("coalesced");
    expect(one.matrix.ids).toEqual(["a", "b"]);
    expect(two.matrix.ids).toEqual(["b", "a"]);
    expect(two.matrix.t[1]).toBe(one.matrix.t[1]);
  });

  it("serves a repeated request from the cache", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(durations(600));
    await getTravelMatrix({ ids: ["a", "b"], coordinates, config, fetchImpl });
    const again = await getTravelMatrix({ ids: ["a", "b"], coordinates, config, fetchImpl });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(again.reason).toBe("cached");
    expect(routingCacheSize()).toBe(1);
  });

  it("does not cache an estimate-only result", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({}, 500));
    await getTravelMatrix({ ids: ["a", "b"], coordinates, config, fetchImpl });
    expect(routingCacheSize()).toBe(0);
  });

  it("skips the network when it is not allowed", async () => {
    const fetchImpl = vi.fn();
    const result = await getTravelMatrix({
      ids: ["a", "b"],
      coordinates,
      config,
      fetchImpl,
      allowNetwork: false,
    });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(result.matrix.source).toBe("estimate");
  });
});
