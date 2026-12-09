const PACIFIC_TIME_ZONE = "America/Los_Angeles";

export type WallClock = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

function wallClockIn(instant: number, timeZone: string): WallClock {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(new Date(instant));

  const read = (type: string): number => {
    const part = parts.find((candidate) => candidate.type === type);
    return part ? Number(part.value) : 0;
  };

  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: read("hour") % 24,
    minute: read("minute"),
    second: read("second"),
  };
}

function utcFromWall(clock: WallClock): number {
  return Date.UTC(
    clock.year,
    clock.month - 1,
    clock.day,
    clock.hour,
    clock.minute,
    clock.second,
  );
}

/** The zone offset in ms at this instant (Los Angeles: -8h or -7h). */
function zoneOffsetMs(instant: number, timeZone: string): number {
  return utcFromWall(wallClockIn(instant, timeZone)) - instant;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** The calendar date in Pacific time, e.g. "2026-05-31". Stable across DST. */
export function pacificDayKey(now = Date.now()): string {
  const local = wallClockIn(now, PACIFIC_TIME_ZONE);
  return `${local.year}-${pad(local.month)}-${pad(local.day)}`;
}

/**
 * A stable epoch for the start of the current Pacific calendar day.
 *
 * This is used as an identity, not as a real instant: every request made during
 * the same Pacific day derives the same number, and a new day derives a new one.
 * Deriving it from the day key keeps it stable across DST changes.
 */
export function pacificDayStart(now = Date.now()): number {
  return Date.parse(`${pacificDayKey(now)}T00:00:00Z`);
}

/** The next Pacific midnight as a real instant in epoch ms. */
export function nextPacificMidnight(now = Date.now()): number {
  const local = wallClockIn(now, PACIFIC_TIME_ZONE);
  const startOfLocalDay = utcFromWall({ ...local, hour: 0, minute: 0, second: 0 });
  const nextLocalMidnightWall = startOfLocalDay + 24 * 60 * 60_000;

  // At most one DST change can happen before the next midnight, so correcting
  // with the offset at the estimate is exact.
  const estimate = nextLocalMidnightWall - zoneOffsetMs(now, PACIFIC_TIME_ZONE);
  return nextLocalMidnightWall - zoneOffsetMs(estimate, PACIFIC_TIME_ZONE);
}

/** Midnight UTC. Google Places resets its daily cap on UTC. */
export function nextUtcMidnight(now = Date.now()): number {
  const date = new Date(now);
  return Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate() + 1,
    0,
    0,
    0,
    0,
  );
}

/** A stable identity for the current UTC day, used like pacificDayStart. */
export function utcDayStart(now = Date.now()): number {
  const date = new Date(now);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

/** Seconds until the given instant, rounded up for Retry-After headers. */
export function secondsUntil(instant: number, now = Date.now()): number {
  return Math.max(0, Math.ceil((instant - now) / 1000));
}
