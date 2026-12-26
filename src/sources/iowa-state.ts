/**
 * Loads the water of each past day from Iowa State University, which combines
 * radar and rain gauges. It covers the lower 48 states.
 *
 * Its days are those of Central time everywhere. Elsewhere, the water of an
 * hour or two around midnight counts for the day before or after.
 *
 * @see https://mesonet.agron.iastate.edu/iemre/
 */
import { type CalendarDate, addDays, localDate } from "../calendar";
import { type Coordinates, DAYS_BACK } from "../config";
import { MM_PER_INCH } from "../units";
import { asAmount, asObject, readArray, readString } from "./json-fields";
import type { JsonObject } from "./json-fields";
import { requestJson } from "./json-request";

const ADDRESS = "https://mesonet.agron.iastate.edu/iemre";
const TIMEOUT_MS = 20_000;
export const RADAR_TIME_ZONE = "America/Chicago";

/** West of Central time, the first day of the chart can be a day earlier. */
const DAYS = DAYS_BACK.max + 1;

interface DateRange {
  readonly first: CalendarDate;
  readonly last: CalendarDate;
}

function yearOf(date: CalendarDate): string {
  return date.slice(0, 4);
}

/** The service has no radar amounts for a range that covers two years. */
function splitByYear({ first, last }: DateRange): DateRange[] {
  if (yearOf(first) === yearOf(last)) {
    return [{ first, last }];
  }
  return [
    { first, last: `${yearOf(first)}-12-31` },
    { first: `${yearOf(last)}-01-01`, last },
  ];
}

async function loadDays(
  dates: string,
  { latitude, longitude }: Coordinates,
): Promise<JsonObject[]> {
  const path = `${dates}/${String(latitude)}/${String(longitude)}/json`;
  const json = await requestJson(new URL(`${ADDRESS}/${path}`), TIMEOUT_MS);
  const answer = asObject(json, "of Iowa State");
  return readArray(answer, "data").map((day) => asObject(day, "of a day"));
}

/** Returns the water of each day that the service knows, by date. */
export async function loadRadarWater(
  place: Coordinates,
  now: Date,
): Promise<ReadonlyMap<CalendarDate, number>> {
  const today = localDate(now, RADAR_TIME_ZONE);
  const past = { first: addDays(today, -DAYS), last: addDays(today, -1) };
  // Only the request for a single day has the water of today.
  const [todayOnly, ...pastDays] = await Promise.all([
    loadDays(`daily/${today}`, place),
    ...splitByYear(past).map(({ first, last }) =>
      loadDays(`multiday/${first}/${last}`, place),
    ),
  ]);

  const waterMm = new Map<CalendarDate, number>();
  const add = (date: CalendarDate, day: JsonObject) => {
    const inches = asAmount(day.mrms_precip_in);
    if (inches !== null) {
      waterMm.set(date, inches * MM_PER_INCH);
    }
  };
  for (const day of pastDays.flat()) {
    add(readString(day, "date"), day);
  }
  for (const day of todayOnly) {
    add(today, day);
  }
  return waterMm;
}
