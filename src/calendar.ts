/**
 * Calendar days at a location. A day is a date such as `2026-12-25`, because a
 * JavaScript `Date` is a moment, and one moment is on different dates in
 * different places.
 */

/** A date in the form `YYYY-MM-DD`, which also sorts in the order of time. */
export type CalendarDate = string;

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

/** No time zone is further than 14 hours from UTC. */
const MAX_OFFSET_MINUTES = 15 * 60;

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  const existing = formatters.get(timeZone);
  if (existing) {
    return existing;
  }
  const created = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  formatters.set(timeZone, created);
  return created;
}

/** Returns the last full hour of UTC. The weather data has the same hours. */
export function startOfHour(moment: Date): Date {
  return new Date(Math.floor(moment.getTime() / HOUR_MS) * HOUR_MS);
}

/** Returns the date of a moment at a location. */
export function localDate(moment: Date, timeZone: string): CalendarDate {
  // Only the parts are safe: browsers disagree on the order of a whole date.
  const parts = formatterFor(timeZone).formatToParts(moment);
  const valueOf = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return [valueOf("year"), valueOf("month"), valueOf("day")].join("-");
}

/** Returns the date that is a number of days later, or earlier if negative. */
export function addDays(date: CalendarDate, count: number): CalendarDate {
  const day = new Date(date);
  day.setUTCDate(day.getUTCDate() + count);
  return day.toISOString().slice(0, date.length);
}

/**
 * Searches for the first moment of a day, because a day does not always begin
 * at 0:00: some places change their clocks at midnight.
 */
function findStartOfDay(date: CalendarDate, timeZone: string): number {
  const utcMidnight = new Date(date).getTime();
  let before = -MAX_OFFSET_MINUTES;
  let start = MAX_OFFSET_MINUTES;
  while (start - before > 1) {
    const middle = Math.floor((before + start) / 2);
    const moment = new Date(utcMidnight + middle * MINUTE_MS);
    if (localDate(moment, timeZone) < date) {
      before = middle;
    } else {
      start = middle;
    }
  }
  return utcMidnight + start * MINUTE_MS;
}

/** The card needs the same days again and again, and the search is slow. */
const dayStarts = new Map<string, number>();

/** Returns the first moment of a day at a location. */
export function startOfDay(date: CalendarDate, timeZone: string): Date {
  const key = `${timeZone} ${date}`;
  const startMs = dayStarts.get(key) ?? findStartOfDay(date, timeZone);
  dayStarts.set(key, startMs);
  return new Date(startMs);
}
