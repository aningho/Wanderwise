import { describe, expect, it } from "vitest";

import {
  addDays,
  autoCalcDates,
  daysBetween,
  inferEndDate,
  inferStartDate,
  inferTripDays,
  parseDateOnly,
  passportExpiryWarning,
} from "@/lib/dates";

describe("date helpers", () => {
  it("adds days across month boundaries", () => {
    expect(addDays("2026-01-30", 3)).toBe("2026-02-02");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("counts inclusive days between dates", () => {
    expect(daysBetween("2026-01-01", "2026-01-04")).toBe(4);
    expect(daysBetween("2026-01-04", "2026-01-01")).toBeNull();
    expect(daysBetween("not-a-date", "2026-01-01")).toBeNull();
  });

  it("calculates the third date value when two are known", () => {
    expect(autoCalcDates({ startDate: "2026-01-01", days: 4 })).toEqual({
      startDate: "2026-01-01",
      endDate: "2026-01-04",
      days: 4,
    });

    expect(autoCalcDates({ endDate: "2026-01-04", days: 4 }).startDate).toBe("2026-01-01");

    expect(autoCalcDates({ startDate: "2026-01-01", endDate: "2026-01-04" })).toEqual({
      startDate: "2026-01-01",
      endDate: "2026-01-04",
      days: 4,
    });
  });

  it("falls back to a three-day trip and caps the length", () => {
    expect(inferTripDays({})).toBe(3);
    expect(inferTripDays({ days: 99 })).toBe(21);
    expect(inferStartDate({ endDate: "2026-01-04", days: 4 })).toBe("2026-01-01");
    expect(inferEndDate({ startDate: "2026-01-01", days: 4 })).toBe("2026-01-04");
  });

  it("accepts a plain date and an ISO datetime for display", () => {
    expect(parseDateOnly("2026-01-04")?.toISOString()).toContain("2026-01-04");
    expect(parseDateOnly("2026-01-04T10:00:00.000Z")?.toISOString()).toContain("2026-01-04");
    expect(parseDateOnly("04/01/2026")).toBeNull();
  });

  it("warns when a passport expires within six months of travel", () => {
    expect(passportExpiryWarning("2026-05-01", "2026-12-01")).toContain("six months");
    expect(passportExpiryWarning("2028-05-01", "2026-12-01")).toBeNull();
  });
});
