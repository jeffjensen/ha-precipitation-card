/**
 * Loads the weather of a weather model from Open-Meteo, for any place on Earth.
 * The card always needs it: it gives the time zone, and the temperatures that
 * split the water of the other sources into rain and snow.
 *
 * @see https://open-meteo.com/en/docs
 */
import { type Coordinates, DAYS_AHEAD, DAYS_BACK } from "../config";
import type { HourlyWeather } from "../precipitation";
import {
  asAmount,
  asObject,
  readArray,
  readObject,
  readString,
} from "./json-fields";
import { requestJson } from "./json-request";

const ADDRESS = "https://api.open-meteo.com/v1/forecast";
const TIMEOUT_MS = 20_000;
const HOUR_MS = 3_600_000;

/**
 * Tells seconds from milliseconds. As seconds, this number is in the year 5138,
 * and as milliseconds, it is in 1973.
 */
const SECONDS_LIMIT = 100_000_000_000;

/** The weather of the past days and the forecast, in one list. */
export interface ModelWeather {
  /** The time zone of the place. */
  readonly timeZone: string;
  readonly hours: readonly HourlyWeather[];
}

/** Without the time zone, the browser cannot tell when a day starts. */
export class UnknownTimeZoneError extends Error {
  override readonly name = "UnknownTimeZoneError";
}

function createAddress({ latitude, longitude }: Coordinates): URL {
  const url = new URL(ADDRESS);
  // Today counts as a day of the forecast, and the last hour of a day is in the
  // data of the next day.
  const forecastDays = DAYS_AHEAD.max + 2;
  url.search = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    hourly: "precipitation,temperature_2m",
    past_days: String(DAYS_BACK.max),
    forecast_days: String(forecastDays),
    timezone: "auto",
    timeformat: "unixtime",
  }).toString();
  return url;
}

/** Checks a unit, because a wrong one would show a wrong amount. */
function checkUnits(answer: Readonly<Record<string, unknown>>): void {
  const units = readObject(answer, "hourly_units");
  if (units.precipitation !== "mm" || units.temperature_2m !== "°C") {
    throw new Error("Open-Meteo answered in other units.");
  }
}

/**
 * Checks a time zone, because an old browser does not know the newest ones. An
 * unknown one would otherwise fail later, each time that the card draws itself.
 */
function checkTimeZone(timeZone: string): void {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
  } catch {
    // Without the name, which tells roughly where the place is.
    throw new UnknownTimeZoneError(
      "The browser does not know the time zone of the place.",
    );
  }
}

/**
 * Reads a time in seconds since 1970, as the card asks for, or in milliseconds.
 * Any other number would become a date far away, and the card would show no
 * weather and no error.
 */
function readTime(value: unknown): Date {
  const time = asAmount(value) ?? Number.NaN;
  const milliseconds = time < SECONDS_LIMIT ? time * 1000 : time;
  if (milliseconds >= SECONDS_LIMIT && milliseconds < SECONDS_LIMIT * 1000) {
    return new Date(milliseconds);
  }
  throw new Error("Open-Meteo answered with an unknown time.");
}

export async function loadModelWeather(
  place: Coordinates,
): Promise<ModelWeather> {
  const json = await requestJson(createAddress(place), TIMEOUT_MS);
  const answer = asObject(json, "of Open-Meteo");
  checkUnits(answer);
  const timeZone = readString(answer, "timezone");
  checkTimeZone(timeZone);
  const hourly = readObject(answer, "hourly");
  const water = readArray(hourly, "precipitation");
  const temperatures = readArray(hourly, "temperature_2m");

  const times = readArray(hourly, "time");
  if (times.length === 0) {
    // The card would otherwise replace its weather with nothing.
    throw new Error("Open-Meteo answered without hours.");
  }

  const hours = times.map((time, index): HourlyWeather => {
    const end = readTime(time);
    return {
      // The amount is what fell in the hour before the time.
      start: new Date(end.getTime() - HOUR_MS),
      waterMm: asAmount(water[index]),
      temperatureC: asAmount(temperatures[index]),
    };
  });
  return { timeZone, hours };
}
