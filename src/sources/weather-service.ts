/**
 * Loads the forecast of the National Weather Service of the United States, for
 * the next 3 to 8 days. A forecaster checks it, unlike that of a weather model.
 *
 * @see https://www.weather.gov/documentation/services-web-api
 */
import type { Coordinates } from "../config";
import type { HourlyWeather, PrecipitationKind } from "../precipitation";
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

/**
 * What the service calls the water that falls. It has other types too, such as
 * `fog`, or `blowing_snow` for snow that already lies on the ground.
 *
 * @see https://api.weather.gov/openapi.json
 */
const KIND_OF_TYPE: ReadonlyMap<unknown, PrecipitationKind> = new Map([
  ["drizzle", "rain"],
  ["freezing_drizzle", "rain"],
  ["freezing_rain", "rain"],
  ["rain", "rain"],
  ["rain_showers", "rain"],
  ["sleet", "snow"],
  ["snow", "snow"],
  ["snow_showers", "snow"],
]);

/** A duration of whole days and hours, such as `P1DT6H`. */
const DURATION = /^P(?:(\d+)D)?(?:T(\d+)H)?$/;

export interface OfficialForecast {
  /** The nearest town, such as `Buffalo, NY`, or `null`. */
  readonly town: string | null;
  /**
   * The hours for which the service forecasts the water or the temperature. It
   * often has the temperature of more days than the water.
   */
  readonly hours: readonly HourlyWeather[];
}

/** One value of the forecast, which holds for one or more hours. */
interface ForecastValue<T> {
  readonly startMs: number;
  readonly hours: number;
  readonly value: T;
}

function readValue<T>(
  json: unknown,
  convert: (value: unknown) => T,
): ForecastValue<T> {
  const entry = asObject(json, "of a value");
  const [start = "", duration = ""] = readString(entry, "validTime").split("/");
  const startMs = Date.parse(start);
  const [, days, hours] = DURATION.exec(duration) ?? [];
  const length = Number(days ?? 0) * HOURS_PER_DAY + Number(hours ?? 0);
  if (Number.isNaN(startMs) || length === 0) {
    throw new Error(`Cannot read the time ${start}/${duration}.`);
  }
  return { startMs, hours: length, value: convert(entry.value) };
}

/** Reads the amounts of one name, and checks their unit. */
function readAmounts(
  grid: JsonObject,
  name: string,
  unit: string,
): ForecastValue<number | null>[] {
  const layer = readObject(grid, name);
  const values = readArray(layer, "values").map((value) =>
    readValue(value, asAmount),
  );
  // A forecast without values also has no unit.
  if (values.length > 0 && layer.uom !== unit) {
    throw new Error(`The Weather Service gave ${name} in another unit.`);
  }
  return values;
}

function hoursOf({ startMs, hours }: ForecastValue<unknown>): number[] {
  return Array.from({ length: hours }, (_, index) => startMs + index * HOUR_MS);
}

/** Lists the value of each hour by its start. */
function valuesByHour<T>(
  values: readonly ForecastValue<T>[],
): ReadonlyMap<number, T> {
  return new Map(
    values.flatMap((entry) =>
      hoursOf(entry).map((time) => [time, entry.value] as const),
    ),
  );
}

/** Returns `null` when the types name no kind, or both. */
function readKind(types: unknown): PrecipitationKind | null {
  const kinds = (Array.isArray(types) ? types : []).flatMap(
    (type) => KIND_OF_TYPE.get(asObject(type, "of a type").weather) ?? [],
  );
  const [kind = null, ...otherKinds] = new Set(kinds);
  return otherKinds.length === 0 ? kind : null;
}

/**
 * Lists the kind that the service names for each hour. Open-Meteo also tells
 * rain from snow, so nothing fails here.
 */
function readKinds(
  grid: JsonObject,
): ReadonlyMap<number, PrecipitationKind | null> {
  try {
    const layer = readObject(grid, "weather");
    const values = readArray(layer, "values");
    return valuesByHour(values.map((value) => readValue(value, readKind)));
  } catch {
    return new Map();
  }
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

  const water = readAmounts(grid, "quantitativePrecipitation", "wmoUnit:mm");
  const waterAt = valuesByHour(
    water.map((entry) => ({
      ...entry,
      // The value is the water of all its hours together.
      value: entry.value === null ? null : entry.value / entry.hours,
    })),
  );
  const temperatureAt = valuesByHour(
    readAmounts(grid, "temperature", "wmoUnit:degC"),
  );
  const kindAt = readKinds(grid);
  const times = new Set([...waterAt.keys(), ...temperatureAt.keys()]);
  const hours = [...times].map((time): HourlyWeather => ({
    start: new Date(time),
    waterMm: waterAt.get(time) ?? null,
    temperatureC: temperatureAt.get(time) ?? null,
    kind: kindAt.get(time) ?? null,
  }));
  return { town: readTown(office), hours };
}
