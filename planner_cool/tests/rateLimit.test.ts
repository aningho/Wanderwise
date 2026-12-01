import { beforeEach, describe, expect, it } from "vitest";

import { rateLimit, resetRateLimits } from "@/lib/rateLimit";

describe("in-memory rate limiter", () => {
  beforeEach(() => {
    resetRateLimits();
  });

  it("allows ten requests and blocks the eleventh", () => {
    for (let index = 0; index < 10; index += 1) {
      const result = rateLimit("203.0.113.1", { now: 1000, limit: 10, windowMs: 60_000 });
      expect(result.ok).toBe(true);
    }

    const blocked = rateLimit("203.0.113.1", { now: 1000, limit: 10, windowMs: 60_000 });
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(60);
  });

  it("resets after the window", () => {
    for (let index = 0; index < 10; index += 1) {
      rateLimit("ip", { now: 1000, limit: 10, windowMs: 60_000 });
    }
    expect(rateLimit("ip", { now: 60_999, limit: 10, windowMs: 60_000 }).ok).toBe(false);
    expect(rateLimit("ip", { now: 61_000, limit: 10, windowMs: 60_000 }).ok).toBe(true);
  });

  it("keeps separate buckets for separate IPs", () => {
    rateLimit("a", { now: 0, limit: 1, windowMs: 60_000 });
    expect(rateLimit("a", { now: 0, limit: 1, windowMs: 60_000 }).ok).toBe(false);
    expect(rateLimit("b", { now: 0, limit: 1, windowMs: 60_000 }).ok).toBe(true);
  });
});
