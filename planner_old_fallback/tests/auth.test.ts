import { describe, expect, it } from "vitest";

import { safeNextPath } from "@/lib/auth/validation";

describe("safeNextPath", () => {
  it("keeps same-site paths", () => {
    expect(safeNextPath("/trips")).toBe("/trips");
    expect(safeNextPath("/plan/abc?x=1")).toBe("/plan/abc?x=1");
  });

  it("falls back for missing values", () => {
    expect(safeNextPath(null)).toBe("/");
    expect(safeNextPath(undefined, "/trips")).toBe("/trips");
    expect(safeNextPath("", "/trips")).toBe("/trips");
  });

  it("blocks protocol-relative and absolute redirects", () => {
    expect(safeNextPath("//evil.example")).toBe("/");
    expect(safeNextPath("/\\evil.example")).toBe("/");
    expect(safeNextPath("https://evil.example")).toBe("/");
    expect(safeNextPath("javascript:alert(1)")).toBe("/");
    expect(safeNextPath("trips")).toBe("/");
  });
});
