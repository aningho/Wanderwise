import { MAX_TRIP_DAYS } from "@/lib/constants";

/** Work in plain YYYY-MM-DD strings to avoid timezone surprises. */
export function todayISO(now = new Date()): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const day = String(now.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseDateOnly(value?: string | null): Date | null {
  if (!value) return null;
  // Accept a plain YYYY-MM-DD date, and tolerate an ISO datetime from AI output.
  const match = /^(\d{4}-\d{2}-\d{2})(?:$|T)/.exec(value);
  if (!match) return null;
  const date = new Date(`${match[1]}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function addDays(iso: string, days: number): string {
  const date = parseDateOnly(iso);
  if (!date) return iso;
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Inclusive day count between two dates. 2026-01-01 → 2026-01-04 = 4 days. */
export function daysBetween(start?: string | null, end?: string | null): number | null {
  const a = parseDateOnly(start);
  const b = parseDateOnly(end);
  if (!a || !b) return null;
  const diff = Math.round((b.getTime() - a.getTime()) / 86_400_000);
  return diff >= 0 ? diff + 1 : null;
}

/**
 * If two of start date, end date and day count are known, calculate the third.
 * If all three are known, they are returned unchanged.
 */
export function autoCalcDates(input: {
  startDate?: string;
  endDate?: string;
  days?: number;
}): { startDate?: string; endDate?: string; days?: number } {
  const { startDate, endDate } = input;
  let days = input.days;

  if (startDate && endDate) {
    days = daysBetween(startDate, endDate) ?? days;
    return { startDate, endDate, days };
  }

  if (startDate && days) {
    return { startDate, endDate: addDays(startDate, days - 1), days };
  }

  if (endDate && days) {
    return { startDate: addDays(endDate, -(days - 1)), endDate, days };
  }

  return { startDate, endDate, days };
}

/** Number of days used by the APIs. Missing values fall back to a 3-day trip. */
export function inferTripDays(input: {
  startDate?: string | null;
  endDate?: string | null;
  days?: number | null;
}): number {
  const fromDates = daysBetween(input.startDate, input.endDate);
  const days = input.days ?? fromDates ?? 3;
  return Math.min(Math.max(Math.round(days), 1), MAX_TRIP_DAYS);
}

export function inferStartDate(input: {
  startDate?: string | null;
  endDate?: string | null;
  days?: number | null;
}): string | null {
  if (input.startDate) return input.startDate;
  if (input.endDate) {
    const days = inferTripDays(input);
    return addDays(input.endDate, -(days - 1));
  }
  return null;
}

export function inferEndDate(input: {
  startDate?: string | null;
  endDate?: string | null;
  days?: number | null;
}): string | null {
  if (input.endDate) return input.endDate;
  if (input.startDate) return addDays(input.startDate, inferTripDays(input) - 1);
  return null;
}

export function formatDate(value?: string | null): string {
  const date = parseDateOnly(value);
  if (!date) return "Flexible";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function formatDateShort(value?: string | null): string {
  const date = parseDateOnly(value);
  if (!date) return "Flexible";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(date);
}

export function formatDateRange(start?: string | null, end?: string | null): string {
  if (!start && !end) return "Dates flexible";
  if (start && !end) return `From ${formatDate(start)}`;
  if (!start && end) return `Until ${formatDate(end)}`;
  return `${formatDateShort(start)} – ${formatDate(end)}`;
}

export function formatDateTime(value?: string | null): string {
  if (!value) return "Not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

/** Passport validity warning: less than six months after the trip starts. */
export function passportExpiryWarning(
  passportValidTill?: string | null,
  tripStart?: string | null,
): string | null {
  const expiry = parseDateOnly(passportValidTill);
  if (!expiry) return null;
  const start = parseDateOnly(tripStart) ?? parseDateOnly(todayISO());
  if (!start) return null;
  const sixMonthsLater = new Date(start);
  sixMonthsLater.setUTCMonth(sixMonthsLater.getUTCMonth() + 6);
  if (expiry < sixMonthsLater) {
    return "Your passport expires within six months of travel. Many countries require six months of validity — please check before booking.";
  }
  return null;
}
