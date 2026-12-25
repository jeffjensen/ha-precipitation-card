/**
 * Splits water into rain and snow by temperature. The weather services report
 * total water, so without the split, melted snow would also count as rain.
 */
import type { HourlyWeather } from "./precipitation";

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
  { belowF: 35, ratio: 5 },
];

/**
 * The usual ratio, where the temperature gives none: a snow report has no
 * temperature, and the air is too warm when it rains.
 */
const USUAL_RATIO = 10;

const MM_PER_CM = 10;

/** Converts to a hundredth of a degree, so that 35°F stays exactly 35. */
function toFahrenheit(celsius: number): number {
  const fahrenheit = (celsius * 9) / 5 + 32;
  return Math.round(fahrenheit * 100) / 100;
}

/** Returns 0 when it is too warm for snow. */
function snowRatio(temperatureC: number): number {
  const temperatureF = toFahrenheit(temperatureC);
  const match = SNOW_RATIOS.find(({ belowF }) => temperatureF < belowF);
  return match?.ratio ?? 0;
}

interface WeightedHour {
  readonly weight: number;
  readonly ratio: number;
}

/** Leaves out the hours without a temperature. */
function weightHours(hours: readonly HourlyWeather[]): WeightedHour[] {
  return hours.flatMap(({ waterMm, temperatureC }) => {
    if (temperatureC === null) {
      return [];
    }
    return [{ weight: waterMm ?? 0, ratio: snowRatio(temperatureC) }];
  });
}

function sumOf(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0);
}

/** Returns the most water that a depth of snow can have, when it is wet. */
export function mostSnowWaterMm(snowCm: number): number {
  const wettest = Math.min(...SNOW_RATIOS.map(({ ratio }) => ratio));
  return (snowCm * MM_PER_CM) / wettest;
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
  const weighted = weightHours(hours);
  if (weighted.length === 0) {
    return { rainMm: null, snowCm: null };
  }

  const hourlyWater = sumOf(weighted.map(({ weight }) => weight));
  const shares = weighted.map(({ weight, ratio }) => {
    const share =
      hourlyWater === 0 ? 1 / weighted.length : weight / hourlyWater;
    return { waterMm: waterMm * share, ratio };
  });

  const rain = shares.filter(({ ratio }) => ratio === 0);
  const snowDepthsMm = shares.map((share) => share.waterMm * share.ratio);
  return {
    rainMm: sumOf(rain.map((share) => share.waterMm)),
    snowCm: sumOf(snowDepthsMm) / MM_PER_CM,
  };
}
