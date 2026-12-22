/** Time zone helpers for the admin (no server-only code, so pages in the browser can use them too). */

export const DEFAULT_TIMEZONE = "America/Chicago";

export function isTimeZone(tz: unknown): tz is string {
  if (typeof tz !== "string" || !tz) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** All time zone names the browser or server knows, e.g. "Asia/Tbilisi". */
export function allTimeZones(): string[] {
  const list = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.("timeZone") ?? [];
  return list.length ? list : [DEFAULT_TIMEZONE, "Asia/Tbilisi", "UTC"];
}

/** How far the zone is ahead of UTC at this moment, in milliseconds. */
function offsetAt(ms: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(new Date(ms));
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(ms / 1000) * 1000;
}

/** "2026-12-24T09:30" as a wall-clock time in `timeZone` → the actual moment (a Date), or null if it doesn't parse. */
export function zonedTimeToDate(local: string, timeZone: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m || !isTimeZone(timeZone)) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  // Twice, because the offset at the guess can differ from the offset at the answer around daylight saving changes.
  let result = guess - offsetAt(guess, timeZone);
  result = guess - offsetAt(result, timeZone);
  return new Date(result);
}

/** A moment as "2026-12-24T09:30" on the wall clock of `timeZone` (what a datetime-local input takes). */
export function dateToZonedInput(date: Date, timeZone: string): string {
  return new Date(date.getTime() + offsetAt(date.getTime(), timeZone)).toISOString().slice(0, 16);
}

/** "Thu, Dec 24, 2026, 9:30 AM" in `timeZone`. */
export function formatInZone(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** Weekday (0 = Sunday) and "YYYY-MM-DD" of a moment on the wall clock of `timeZone`. */
function localDay(ms: number, timeZone: string): { weekday: number; date: string } {
  const local = dateToZonedInput(new Date(ms), timeZone);
  const [y, m, d] = local.slice(0, 10).split("-").map(Number);
  return { weekday: new Date(Date.UTC(y, m - 1, d)).getUTCDay(), date: local.slice(0, 10) };
}

const addDays = (date: string, days: number) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
};

/**
 * The weekly send time (`weekday` 0-6, `hour` 0-23, on the wall clock of
 * `timeZone`) nearest to `nowMs`: the latest one that has already come
 * (`"before"`), or the earliest one still to come (`"after"`).
 */
export function weeklySlot(nowMs: number, timeZone: string, weekday: number, hour: number, direction: "before" | "after"): Date {
  const hh = String(hour).padStart(2, "0");
  const today = localDay(nowMs, timeZone).date;
  const step = direction === "before" ? -1 : 1;
  for (let k = 0; k <= 8; k++) {
    const date = addDays(today, k * step);
    const [y, m, d] = date.split("-").map(Number);
    if (new Date(Date.UTC(y, m - 1, d)).getUTCDay() !== weekday) continue;
    const slot = zonedTimeToDate(`${date}T${hh}:00`, timeZone);
    if (slot && (direction === "before" ? slot.getTime() <= nowMs : slot.getTime() > nowMs)) return slot;
  }
  throw new Error("No weekly slot found."); // Can't happen: one in every 7 days matches.
}

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
