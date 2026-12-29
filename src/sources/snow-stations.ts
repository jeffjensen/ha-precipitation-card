/**
 * Loads the new snow that people and airports measured near a place, from the
 * Applied Climate Information System (ACIS) of the United States.
 *
 * @see https://www.rcc-acis.org/docs_webservices.html
 */
import { type CalendarDate, addDays } from "../calendar";
import { type Coordinates, DAYS_BACK } from "../config";
import { CM_PER_INCH } from "../units";
import { asAmount, asObject, readArray, readObject } from "./json-fields";
import { requestJson } from "./json-request";

const ADDRESS = "https://data.rcc-acis.org/MultiStnData";

/** The service can need 20 seconds when it did not have the same request. */
const TIMEOUT_MS = 60_000;

/**
 * Snow differs a lot from place to place. The report of a station farther away
 * is no better than the estimate of the card for the place itself.
 */
const MAX_DISTANCE_KM = 5;
const KM_PER_DEGREE = 111.2;

/**
 * A report covers the 24 hours before its time. Most volunteers report in the
 * morning, so most of that snow fell on the day before.
 */
const LAST_MORNING_HOUR = 12;
const USUAL_MORNING_HOUR = 7;
const HOURS_PER_DAY = 24;

/** One report of a station. */
interface SnowReport {
  readonly date: CalendarDate;
  /** From 1 to 24, or `null` when the service lost it. */
  readonly hour: number | null;
  readonly snowCm: number;
}

interface Station {
  readonly distanceKm: number;
  readonly reports: readonly SnowReport[];
}

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** How many kilometers one degree of longitude has at a place. */
function kmPerDegreeEast({ latitude }: Coordinates): number {
  return KM_PER_DEGREE * Math.cos(toRadians(latitude));
}

function createAddress(place: Coordinates, dates: readonly CalendarDate[]) {
  const { latitude, longitude } = place;
  const north = MAX_DISTANCE_KM / KM_PER_DEGREE;
  const east = MAX_DISTANCE_KM / kmPerDegreeEast(place);
  const box = [
    longitude - east,
    latitude - north,
    longitude + east,
    latitude + north,
  ];
  const url = new URL(ADDRESS);
  const params = {
    bbox: box.map((degrees) => degrees.toFixed(3)).join(","),
    // Chrome has `Array.at` only since version 92.
    sdate: dates[0],
    edate: dates[dates.length - 1],
    elems: [{ name: "snow", add: "t" }],
    meta: "ll",
  };
  url.searchParams.set("params", JSON.stringify(params));
  return url;
}

/**
 * Reads an amount in inches. `T` is a trace, `M` is a missing report, and a
 * number with another letter covers several days or an unknown time.
 */
function readSnowCm(text: unknown): number | null {
  if (text === "T") {
    return 0;
  }
  if (typeof text !== "string" || !/^\d+(\.\d+)?$/.test(text)) {
    return null;
  }
  return Number(text) * CM_PER_INCH;
}

function readReport(row: unknown, date: CalendarDate): SnowReport | null {
  // The service lists one value for each kind of amount, and here only snow.
  const [value] = Array.isArray(row) ? (row as unknown[]) : [];
  const [text, time] = Array.isArray(value) ? (value as unknown[]) : [];
  const snowCm = readSnowCm(text);
  if (snowCm === null) {
    return null;
  }
  const hour = asAmount(time);
  const isHour = hour !== null && hour >= 1 && hour <= HOURS_PER_DAY;
  return { date, hour: isHour ? hour : null, snowCm };
}

function readStation(
  json: unknown,
  place: Coordinates,
  dates: readonly CalendarDate[],
): Station {
  const station = asObject(json, "of a station");
  const position = readArray(readObject(station, "meta"), "ll");
  const [longitude, latitude] = position.map(Number);
  const rows = readArray(station, "data");
  const reports = dates.flatMap((date, index) => {
    const report = readReport(rows[index], date);
    return report ? [report] : [];
  });
  return {
    distanceKm: Math.hypot(
      (Number(latitude) - place.latitude) * KM_PER_DEGREE,
      (Number(longitude) - place.longitude) * kmPerDegreeEast(place),
    ),
    reports,
  };
}

/** Finds the hour at which a station reports most often. */
function usualHour(reports: readonly SnowReport[]): number {
  const counts = new Map<number, number>();
  for (const { hour } of reports) {
    if (hour !== null) {
      counts.set(hour, (counts.get(hour) ?? 0) + 1);
    }
  }
  const [mostFrequent] = [...counts].sort(([, a], [, b]) => b - a);
  return mostFrequent?.[0] ?? USUAL_MORNING_HOUR;
}

/**
 * Returns the new snow of each day that has a report. Each day uses the report
 * of the nearest station that has one.
 */
export async function loadSnowReports(
  place: Coordinates,
  now: Date,
): Promise<ReadonlyMap<CalendarDate, number>> {
  // The date in UTC is never before the date in the United States.
  const last = now.toISOString().slice(0, 10);
  const count = DAYS_BACK.max + 2;
  const dates = Array.from({ length: count }, (_, index) =>
    addDays(last, index + 1 - count),
  );
  const json = await requestJson(createAddress(place, dates), TIMEOUT_MS);
  const answer = asObject(json, "of ACIS");
  const stations = readArray(answer, "data")
    .map((station) => readStation(station, place, dates))
    .filter(({ distanceKm }) => distanceKm <= MAX_DISTANCE_KM)
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const snowCm = new Map<CalendarDate, number>();
  for (const { reports } of stations) {
    const hourOfStation = usualHour(reports);
    for (const report of reports) {
      const hour = report.hour ?? hourOfStation;
      const day =
        hour <= LAST_MORNING_HOUR ? addDays(report.date, -1) : report.date;
      if (!snowCm.has(day)) {
        snowCm.set(day, report.snowCm);
      }
    }
  }
  return snowCm;
}
