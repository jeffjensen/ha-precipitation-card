/**
 * Invented weather for the tests and the screenshots: a mixed December at
 * Marquette's public airport. It is not a real report or forecast.
 */
import { type CalendarDate, addDays, startOfDay } from "../src/calendar";
import type { HourlyWeather, Readings } from "../src/precipitation";
import type { Weather } from "../src/weather-loader";

export const SAMPLE_TIME_ZONE = "America/Detroit";

export const SAMPLE_TODAY: CalendarDate = "2026-12-25";

/** 14:00 at the airport. */
export const SAMPLE_NOW = new Date("2026-12-25T19:00:00Z");

const HOUR_MS = 3_600_000;

/** The same weather for a number of hours, from an hour of the day. */
interface Spell {
  readonly day: number;
  readonly fromHour: number;
  readonly hours: number;
  readonly waterMm: number;
}

interface DayTemperature {
  readonly day: number;
  readonly temperatureC: number;
}

/** The invented air is humid, so it rains at 35°F. */
const RAIN_FROM_C = 5 / 3;

/** The days count from today, so yesterday is -1. */
const TEMPERATURES: readonly DayTemperature[] = [
  { day: -10, temperatureC: 6 },
  { day: -9, temperatureC: 5 },
  { day: -8, temperatureC: 3 },
  { day: -7, temperatureC: -2 },
  { day: -6, temperatureC: -6 },
  { day: -5, temperatureC: -4 },
  { day: -4, temperatureC: 0 },
  { day: -3, temperatureC: 4 },
  { day: -2, temperatureC: -1 },
  { day: -1, temperatureC: -5 },
  { day: 0, temperatureC: -3 },
  { day: 1, temperatureC: -4 },
  { day: 2, temperatureC: -1 },
  { day: 3, temperatureC: 3 },
  { day: 4, temperatureC: 5 },
  { day: 5, temperatureC: 2 },
  { day: 6, temperatureC: -3 },
  { day: 7, temperatureC: -7 },
];

const PAST_WEATHER: readonly Spell[] = [
  { day: -10, fromHour: 3, hours: 9, waterMm: 1.1 },
  { day: -9, fromHour: 14, hours: 5, waterMm: 0.5 },
  { day: -7, fromHour: 1, hours: 12, waterMm: 1 },
  { day: -6, fromHour: 8, hours: 6, waterMm: 0.6 },
  { day: -4, fromHour: 10, hours: 8, waterMm: 0.7 },
  { day: -3, fromHour: 2, hours: 10, waterMm: 0.8 },
  { day: -1, fromHour: 15, hours: 9, waterMm: 0.5 },
  { day: 0, fromHour: 0, hours: 6, waterMm: 0.4 },
];

const FORECAST_WEATHER: readonly Spell[] = [
  { day: 0, fromHour: 16, hours: 8, waterMm: 0.6 },
  { day: 1, fromHour: 0, hours: 10, waterMm: 0.7 },
  { day: 3, fromHour: 9, hours: 12, waterMm: 0.5 },
  { day: 4, fromHour: 0, hours: 14, waterMm: 0.9 },
  { day: 6, fromHour: 12, hours: 10, waterMm: 0.4 },
];

/** Stations report the snow of a day later, so yesterday has no report yet. */
const SNOW_REPORTS_CM: ReadonlyMap<number, number> = new Map([
  [-10, 0],
  [-9, 0],
  [-8, 0],
  [-7, 14],
  [-6, 5.8],
  [-5, 0],
  [-4, 3],
  [-3, 0],
  [-2, 0],
]);

function createHour(
  { day, temperatureC }: DayTemperature,
  hourOfDay: number,
  spells: readonly Spell[],
): HourlyWeather {
  const midnight = startOfDay(addDays(SAMPLE_TODAY, day), SAMPLE_TIME_ZONE);
  const start = new Date(midnight.getTime() + hourOfDay * HOUR_MS);
  const spell = spells.find(
    ({ day: spellDay, fromHour, hours }) =>
      spellDay === day && hourOfDay >= fromHour && hourOfDay < fromHour + hours,
  );
  // The afternoon is warmer than the night, so some days are mixed.
  const warmth = 2 * Math.sin(((hourOfDay - 8) * Math.PI) / 12);
  const hourTemperatureC = temperatureC + warmth;
  return {
    start,
    waterMm: spell?.waterMm ?? 0,
    temperatureC: hourTemperatureC,
    kind: hourTemperatureC < RAIN_FROM_C ? "snow" : "rain",
  };
}

function createHours(spells: readonly Spell[]): HourlyWeather[] {
  return TEMPERATURES.flatMap((temperature) =>
    Array.from({ length: 24 }, (_, hourOfDay) =>
      createHour(temperature, hourOfDay, spells),
    ),
  );
}

const observedHours = createHours(PAST_WEATHER).filter(
  ({ start }) => start < SAMPLE_NOW,
);

export const SAMPLE_READINGS: Readings = {
  timeZone: SAMPLE_TIME_ZONE,
  observedUntil: SAMPLE_NOW,
  observedHours,
  observedWaterMm: new Map(),
  measuredSnowCm: new Map(
    [...SNOW_REPORTS_CM].map(([day, snowCm]) => [
      addDays(SAMPLE_TODAY, day),
      snowCm,
    ]),
  ),
  forecastHours: createHours(FORECAST_WEATHER),
};

/** The weather as the card gets it, with the credits of every service. */
export function createWeather(readings: Readings): Weather {
  return {
    loadedAt: SAMPLE_NOW,
    readings,
    sources: ["openMeteo", "weatherService", "iowaState", "acis", "cocorahs"],
    failedSources: [],
    town: "Negaunee, MI",
  };
}
