/**
 * Splits water into rain and snow. The weather services report total water, so
 * without the split, melted snow would also count as rain.
 */
import type { HourlyWeather, PrecipitationKind } from "./precipitation";

/** Rain and snow, or `null` for both when nobody can tell them apart. */
export interface RainAndSnow {
  readonly rainMm: number | null;
  readonly snowCm: number | null;
}

interface SnowRatio {
  /** The ratio applies below this temperature. */
  readonly belowF: number;
  /** The depth of the snow that a depth of 1 of water makes. */
  readonly ratio: number;
}

/**
 * The colder the air, the deeper the snow from the same water. These are this
 * project's own estimates, not an official table.
 */
const SNOW_RATIOS: readonly SnowRatio[] = [
  { belowF: 20, ratio: 20 },
  { belowF: 28, ratio: 15 },
  { belowF: 34, ratio: 10 },
];

/** Warmer snow is wet. */
const WET_SNOW_RATIO = 5;

/**
 * The usual ratio, where the temperature gives none: a snow report has no
 * temperature, and that of rain does not tell how deep it would be as snow.
 */
const USUAL_RATIO = 10;

const MM_PER_CM = 10;

/** Converts to a hundredth of a degree, so that 34°F stays exactly 34. */
function toFahrenheit(celsius: number): number {
  const fahrenheit = (celsius * 9) / 5 + 32;
  return Math.round(fahrenheit * 100) / 100;
}

function snowRatio(temperatureC: number | null): number {
  if (temperatureC === null) {
    return USUAL_RATIO;
  }
  const temperatureF = toFahrenheit(temperatureC);
  const match = SNOW_RATIOS.find(({ belowF }) => temperatureF < belowF);
  return match?.ratio ?? WET_SNOW_RATIO;
}

/** The part of an amount of water that belongs to an hour. */
interface WaterShare {
  readonly waterMm: number;
  readonly temperatureC: number | null;
  readonly kind: PrecipitationKind | null;
}

/**
 * Divides an amount of water among the hours. Each one gets its share of their
 * water, or all get the same when they show no water.
 */
function shareWater(
  waterMm: number,
  hours: readonly HourlyWeather[],
): WaterShare[] {
  const totalMm = sumOf(hours.map((hour) => hour.waterMm ?? 0));
  return hours.map(({ waterMm: hourlyMm, temperatureC, kind }) => {
    const share = totalMm === 0 ? 1 / hours.length : (hourlyMm ?? 0) / totalMm;
    return { waterMm: waterMm * share, temperatureC, kind };
  });
}

function sumOf(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0);
}

/** Returns the most water that a depth of snow can have, when it is wet. */
export function mostSnowWaterMm(snowCm: number): number {
  return (snowCm * MM_PER_CM) / WET_SNOW_RATIO;
}

/** Returns the water that a depth of snow usually has. */
export function snowWaterMm(snowCm: number): number {
  return (snowCm * MM_PER_CM) / USUAL_RATIO;
}

/** Returns the depth of the snow that an amount of rain usually makes. */
export function rainSnowCm(rainMm: number): number {
  return (rainMm * USUAL_RATIO) / MM_PER_CM;
}

/**
 * Splits an amount of water.
 *
 * @param waterMm the total, which can differ from the sum of the hours
 * @param hours the hours that the total covers. Each one counts by its share
 *   of the water, or all count the same when they show no water.
 */
export function splitWater(
  waterMm: number,
  hours: readonly HourlyWeather[],
): RainAndSnow {
  if (waterMm === 0) {
    return { rainMm: 0, snowCm: 0 };
  }
  const hoursWithKind = hours.filter(({ kind }) => kind !== null);
  const shares = shareWater(waterMm, hoursWithKind);
  if (shares.length === 0) {
    return { rainMm: null, snowCm: null };
  }

  const rain = shares.filter(({ kind }) => kind === "rain");
  const snow = shares.filter(({ kind }) => kind === "snow");
  const snowDepthsMm = snow.map(
    (share) => share.waterMm * snowRatio(share.temperatureC),
  );
  return {
    rainMm: sumOf(rain.map((share) => share.waterMm)),
    snowCm: sumOf(snowDepthsMm) / MM_PER_CM,
  };
}

/**
 * Returns the most rain, freezing rain included, that an amount of water can
 * have: the water of the hours that are not too cold for it.
 *
 * @param coldestRainC the coldest temperature of an hour with rain
 * @returns `null` when no hour has a temperature
 */
export function mostRainMm(
  waterMm: number,
  hours: readonly HourlyWeather[],
  coldestRainC: number,
): number | null {
  const known = hours.filter(({ temperatureC }) => temperatureC !== null);
  if (known.length === 0) {
    return null;
  }
  const coldestF = toFahrenheit(coldestRainC);
  const warm = shareWater(waterMm, known).filter(
    ({ temperatureC }) =>
      temperatureC !== null && toFahrenheit(temperatureC) >= coldestF,
  );
  return sumOf(warm.map((share) => share.waterMm));
}
