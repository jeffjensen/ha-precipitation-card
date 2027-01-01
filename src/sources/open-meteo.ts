/**
 * Loads the weather of a weather model from Open-Meteo, for any place on Earth.
 * The card always needs it: it gives the time zone, and tells which hours of the
 * other sources have rain, and which have snow.
 *
 * @see https://open-meteo.com/en/docs
 */
import { type Coordinates, DAYS_AHEAD, DAYS_BACK } from "../config";
import { CARD_TAG } from "../constants";
import type { HourlyWeather, PrecipitationKind } from "../precipitation";
import {
  type JsonObject,
  asAmount,
  asObject,
  readArray,
  readObject,
  readString,
} from "./json-fields";
import { RequestError, requestJson } from "./json-request";
import { isInLower48 } from "./us-time-zones";

const ADDRESS = "https://api.open-meteo.com/v1/forecast";
const TIMEOUT_MS = 20_000;
const HOUR_MS = 3_600_000;

/** The status of an answer when the service got too many requests. */
const TOO_MANY_REQUESTS = 429;

/** The unit of each value that the card asks for. */
const UNIT_OF_VALUE: Readonly<Record<string, string>> = {
  precipitation: "mm",
  snowfall: "cm",
  temperature_2m: "°C",
  wet_bulb_temperature_2m: "°C",
};

/** The values that tell the kind of a model. */
const KIND_VALUES = ["precipitation", "snowfall"];

/** The model that the service chooses for the place. The card shows its water. */
const BEST_MODEL = "best_match";

/**
 * The model of the European weather center, for a second opinion about rain and
 * snow. It forecasts snow for all places. Some models that the service chooses do
 * not, such as those of Scandinavia and Japan, and the service then only calls all
 * water below 0°C snow.
 */
const SECOND_MODEL = "ecmwf_ifs";

/** The depth that the service gives for 1 mm of water. */
const SNOW_CM_PER_MM = 0.7;

/** 33°F. The reports of airports in `docs/weather-sources.adoc` support it. */
const RAIN_FROM_WET_BULB_C = 5 / 9;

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

function createAddress(
  { latitude, longitude }: Coordinates,
  models: readonly string[],
): URL {
  const url = new URL(ADDRESS);
  // Today counts as a day of the forecast, and the last hour of a day is in the
  // data of the next day.
  const forecastDays = DAYS_AHEAD.max + 2;
  // The service begins its list at midnight by the clock of today. After the
  // clocks go back, the oldest day began an hour earlier, so the card asks for
  // one more day.
  const pastDays = DAYS_BACK.max + 1;
  url.search = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    hourly: Object.keys(UNIT_OF_VALUE).join(","),
    models: models.join(","),
    past_days: String(pastDays),
    forecast_days: String(forecastDays),
    timezone: "auto",
    timeformat: "unixtime",
  }).toString();
  return url;
}

/** Without an answer, or after too many requests, one more would not help. */
function isWorthAnotherRequest(error: unknown): boolean {
  if (!(error instanceof RequestError)) {
    return false;
  }
  return error.status !== null && error.status !== TOO_MANY_REQUESTS;
}

/**
 * Asks for both models at once. The card can do without the second one, so it
 * asks again without it after an error, such as when the service no longer knows
 * that model.
 */
async function requestAnswer(place: Coordinates): Promise<JsonObject> {
  const request = async (models: readonly string[]) => {
    const json = await requestJson(createAddress(place, models), TIMEOUT_MS);
    return asObject(json, "of Open-Meteo");
  };
  try {
    return await request([BEST_MODEL, SECOND_MODEL]);
  } catch (error) {
    if (!isWorthAnotherRequest(error)) {
      throw error;
    }
    console.warn(`${CARD_TAG}: Could not load both weather models.`, error);
    return request([BEST_MODEL]);
  }
}

/**
 * Names a value of a model. The service adds the model to the name only when it
 * gets more than one.
 */
function nameOf(value: string, model: string, answer: JsonObject): string {
  const name = `${value}_${model}`;
  const isOnlyModel = !(name in readObject(answer, "hourly_units"));
  return model === BEST_MODEL && isOnlyModel ? value : name;
}

/** Checks the units, because a wrong one would show a wrong amount. */
function hasUnits(
  answer: JsonObject,
  model: string,
  values: readonly string[],
): boolean {
  const units = readObject(answer, "hourly_units");
  return values.every(
    (value) => units[nameOf(value, model, answer)] === UNIT_OF_VALUE[value],
  );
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

/**
 * Rounds to the hundredths that the service gives, because a sum of decimals is
 * not exact.
 */
function toHundredths(mm: number): number {
  return Math.round(mm * 100);
}

/**
 * Tells what falls in an hour by the wet-bulb temperature. It is the temperature
 * to which falling water cools the air.
 */
function kindOfWetBulb(wetBulbC: number): PrecipitationKind {
  return wetBulbC < RAIN_FROM_WET_BULB_C ? "snow" : "rain";
}

/**
 * Tells what falls in an hour in a model. It often has both kinds near freezing,
 * and then the one with more water counts for the whole hour. The water that is
 * not snow counts as rain, and not the `rain` and `showers` of the service: some
 * of its models have the snow of showers in `showers` too.
 *
 * A model has no kind when the two are equal, for an hour that is dry in it, and
 * when it does not tell both amounts.
 */
function kindOfModel(
  waterMm: number | null,
  snowfallCm: number | null,
): PrecipitationKind | null {
  if (waterMm === null || snowfallCm === null) {
    return null;
  }
  const snow = toHundredths(snowfallCm / SNOW_CM_PER_MM);
  const rain = toHundredths(waterMm) - snow;
  if (snow === rain) {
    return null;
  }
  return snow > rain ? "snow" : "rain";
}

/**
 * Decides with a second opinion. The two models and the wet-bulb temperature are
 * each wrong in other places, so two of the three decide: the models when they
 * agree, and else the wet-bulb temperature. It decides alone when a model has no
 * kind. For many places, the service chooses the second model itself, and the two
 * then always agree.
 */
function decideKind(
  best: PrecipitationKind | null,
  second: PrecipitationKind | null,
  wetBulbC: number | null,
): PrecipitationKind | null {
  const doModelsAgree = best !== null && best === second;
  return doModelsAgree || wetBulbC === null ? best : kindOfWetBulb(wetBulbC);
}

/** Lists the kinds of a model, by the index of the hour. */
function readKinds(
  answer: JsonObject,
  model: string,
): readonly (PrecipitationKind | null)[] {
  const hourly = readObject(answer, "hourly");
  const water = readArray(hourly, nameOf("precipitation", model, answer));
  const snowfall = readArray(hourly, nameOf("snowfall", model, answer));
  return water.map((waterMm, index) =>
    kindOfModel(asAmount(waterMm), asAmount(snowfall[index])),
  );
}

/**
 * Without a second opinion, the wet-bulb temperature decides, so nothing fails
 * here.
 */
function readSecondKinds(
  answer: JsonObject,
): readonly (PrecipitationKind | null)[] {
  if (!hasUnits(answer, SECOND_MODEL, KIND_VALUES)) {
    return [];
  }
  try {
    return readKinds(answer, SECOND_MODEL);
  } catch {
    return [];
  }
}

export async function loadModelWeather(
  place: Coordinates,
): Promise<ModelWeather> {
  const answer = await requestAnswer(place);
  if (!hasUnits(answer, BEST_MODEL, Object.keys(UNIT_OF_VALUE))) {
    throw new Error("Open-Meteo answered in other units.");
  }
  const timeZone = readString(answer, "timezone");
  checkTimeZone(timeZone);
  const hourly = readObject(answer, "hourly");
  const readBest = (value: string) =>
    readArray(hourly, nameOf(value, BEST_MODEL, answer)).map(asAmount);
  const water = readBest("precipitation");
  const temperatures = readBest("temperature_2m");
  const wetBulbs = readBest("wet_bulb_temperature_2m");
  const kinds = readKinds(answer, BEST_MODEL);
  // The best models of the lower 48 states need no second opinion.
  const secondKinds = isInLower48(timeZone) ? kinds : readSecondKinds(answer);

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
      waterMm: water[index] ?? null,
      // The temperature is that of the time itself, so the one at the start of
      // the hour is an entry earlier. A day then has those of 0:00 to 23:00.
      temperatureC: temperatures[index - 1] ?? null,
      kind: decideKind(
        kinds[index] ?? null,
        secondKinds[index] ?? null,
        wetBulbs[index] ?? null,
      ),
    };
  });
  return { timeZone, hours };
}
