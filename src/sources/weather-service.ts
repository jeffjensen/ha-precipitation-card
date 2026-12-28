/**
 * Loads the forecast of the National Weather Service of the United States, for
 * the next 3 to 8 days. A forecaster checks it, unlike that of a weather model.
 *
 * @see https://www.weather.gov/documentation/services-web-api
 */
import type { Coordinates } from "../config";
import type { HourlyWeather } from "../precipitation";
import {
  asAmount,
  asObject,
  readArray,
  readObject,
  readString,
} from "./json-fields";
import type { JsonObject } from "./json-fields";
import { requestJson } from "./json-request";

const ADDRESS = "https://api.weather.gov/points";
const TIMEOUT_MS = 20_000;
const HOUR_MS = 3_600_000;
const HOURS_PER_DAY = 24;

/**
 * The service lets the browser use a forecast again for up to an hour, even when
 * there is a newer one. So the browser must ask each time whether it changed.
 * Some servers of the service are behind the others. With this mode, unlike with
 * `no-store`, the browser keeps a newer forecast when such a server answers.
 */
const FORECAST_CACHE: RequestCache = "no-cache";

/** A duration of whole days and hours, such as `P1DT6H`. */
const DURATION = /^P(?:(\d+)D)?(?:T(\d+)H)?$/;

export interface OfficialForecast {
  /** The nearest town, such as `Buffalo, NY`, or `null`. */
  readonly town: string | null;
  /** The hours for which the service forecasts an amount of water. */
  readonly hours: readonly HourlyWeather[];
}

/** One value of the forecast, which holds for one or more hours. */
interface ForecastValue {
  readonly startMs: number;
  readonly hours: number;
  readonly value: number | null;
}

function readValue(json: unknown): ForecastValue {
  const entry = asObject(json, "of a value");
  const [start = "", duration = ""] = readString(entry, "validTime").split("/");
  const startMs = Date.parse(start);
  const [, days, hours] = DURATION.exec(duration) ?? [];
  const length = Number(days ?? 0) * HOURS_PER_DAY + Number(hours ?? 0);
  if (Number.isNaN(startMs) || length === 0) {
    throw new Error(`Cannot read the time ${start}/${duration}.`);
  }
  return { startMs, hours: length, value: asAmount(entry.value) };
}

/** Reads one kind of value, and checks its unit. */
function readValues(
  grid: JsonObject,
  name: string,
  unit: string,
): ForecastValue[] {
  const layer = readObject(grid, name);
  const values = readArray(layer, "values").map(readValue);
  // A forecast without values also has no unit.
  if (values.length > 0 && layer.uom !== unit) {
    throw new Error(`The Weather Service gave ${name} in another unit.`);
  }
  return values;
}

function hoursOf({ startMs, hours }: ForecastValue): number[] {
  return Array.from({ length: hours }, (_, index) => startMs + index * HOUR_MS);
}

/** The forecast is good without the name of a town, so nothing fails here. */
function readTown(office: JsonObject): string | null {
  try {
    const nearest = readObject(office, "relativeLocation");
    const town = readObject(nearest, "properties");
    return `${readString(town, "city")}, ${readString(town, "state")}`;
  } catch {
    return null;
  }
}

export async function loadOfficialForecast({
  latitude,
  longitude,
}: Coordinates): Promise<OfficialForecast> {
  const point = `${String(latitude)},${String(longitude)}`;
  const pointJson = await requestJson(
    new URL(`${ADDRESS}/${point}`),
    TIMEOUT_MS,
  );
  const office = readObject(asObject(pointJson, "of a point"), "properties");
  const gridUrl = new URL(readString(office, "forecastGridData"));
  const gridJson = await requestJson(gridUrl, TIMEOUT_MS, FORECAST_CACHE);
  const grid = readObject(asObject(gridJson, "of a forecast"), "properties");

  const water = readValues(grid, "quantitativePrecipitation", "wmoUnit:mm");
  const temperatures = readValues(grid, "temperature", "wmoUnit:degC");
  const temperatureAt = new Map(
    temperatures.flatMap((entry) =>
      hoursOf(entry).map((time) => [time, entry.value] as const),
    ),
  );
  const hours = water.flatMap((entry) =>
    hoursOf(entry).map((time) => ({
      start: new Date(time),
      // The value is the water of all its hours together.
      waterMm: entry.value === null ? null : entry.value / entry.hours,
      temperatureC: temperatureAt.get(time) ?? null,
    })),
  );
  return { town: readTown(office), hours };
}
