import { env } from "./env";

/** Milliseconds to add to a UTC instant to get the wall-clock time in `tz`. */
function tzOffsetMs(tz: string, date: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const asIfUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour") % 24,
    get("minute"),
    get("second"),
  );
  return asIfUtc - date.getTime();
}

/**
 * The calendar day in the app's configured timezone, as YYYY-MM-DD.
 * The spec says "calendar day" without naming a timezone, so the app picks one
 * explicitly (APP_TIMEZONE) and shows the user the reset time it implies.
 */
export function appDay(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: env.timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** The instant at which the current calendar day ends in the app's timezone. */
export function nextDayBoundary(from: Date = new Date()): Date {
  const offset = tzOffsetMs(env.timezone, from);
  const local = new Date(from.getTime() + offset);
  const nextLocalMidnightAsUtc = Date.UTC(
    local.getUTCFullYear(),
    local.getUTCMonth(),
    local.getUTCDate() + 1,
    0,
    0,
    0,
  );
  // Re-measure the offset at the target instant so the answer stays correct
  // across a daylight-saving transition.
  let guess = new Date(nextLocalMidnightAsUtc - offset);
  guess = new Date(nextLocalMidnightAsUtc - tzOffsetMs(env.timezone, guess));
  return guess;
}

export function shortTimezoneName(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: env.timezone,
    timeZoneName: "short",
  }).formatToParts(date);
  return parts.find((p) => p.type === "timeZoneName")?.value ?? env.timezone;
}

/** e.g. "midnight EST, in 6 hours 20 minutes" */
export function resetDescription(from: Date = new Date()): string {
  const boundary = nextDayBoundary(from);
  const minutes = Math.max(0, Math.round((boundary.getTime() - from.getTime()) / 60000));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const parts: string[] = [];
  if (h > 0) parts.push(`${h} hour${h === 1 ? "" : "s"}`);
  if (m > 0 || h === 0) parts.push(`${m} minute${m === 1 ? "" : "s"}`);
  return `midnight ${shortTimezoneName(from)}, in ${parts.join(" ")}`;
}

export function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return "--";
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function formatSeconds(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return "--";
  return `${(ms / 1000).toFixed(ms < 10000 ? 1 : 0)} sec`;
}
