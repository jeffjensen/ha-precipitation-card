/**
 * Compares the water of the past week, and of the coming days, with the weekly
 * target for watering. Water is rain plus melted snow.
 */
import { type CalendarDate, addDays } from "./calendar";
import type { Amounts, DayPrecipitation } from "./precipitation";

/** Today so far and these days before it are the past week. */
export const PAST_DAYS_BEFORE_TODAY = 6;

/** The rest of today and these days after it are the coming days. */
export const COMING_DAYS_AFTER_TODAY = 3;

/** A sum of decimal amounts can be this far from its true value. */
const ROUNDING_ERROR_MM = 1e-6;

/** The water of several days. */
export interface WaterSum {
  /** The water that is known, also of a day with a missing hour. */
  readonly waterMm: number;
  readonly unknownDays: number;
}

export interface Watering {
  readonly past: WaterSum;
  /**
   * The forecast for the hours of earlier days that no service reported yet, or
   * `null` without such hours. These hours are over, but nobody knows yet
   * whether the forecast was right.
   */
  readonly unreported: WaterSum | null;
  readonly expected: WaterSum;
  /** The days whose water is unknown, so today counts only once. */
  readonly unknownDays: number;
}

/** How the water compares with the target. */
export type TargetComparison =
  | { readonly result: "reached" }
  | { readonly result: "reachedByForecast" }
  | { readonly result: "short"; readonly missingMm: number }
  /** An unknown day could still reach the target. */
  | { readonly result: "unknown" };

function sumKnown(amounts: readonly Amounts[]): number {
  return amounts.reduce((sum, { knownWaterMm }) => sum + knownWaterMm, 0);
}

function isPastUnknown({ observed, hasGap }: DayPrecipitation): boolean {
  return hasGap || observed?.waterMm === null;
}

function isForecastUnknown({ expected }: DayPrecipitation): boolean {
  return expected?.waterMm === null;
}

function sumForecast(days: readonly DayPrecipitation[]): WaterSum {
  const forecast = days.flatMap(({ expected }) => expected ?? []);
  return {
    waterMm: sumKnown(forecast),
    unknownDays: days.filter(isForecastUnknown).length,
  };
}

/**
 * Adds up the water that fell and that the forecast expects. Each part of today
 * counts once: what fell is past, and the rest is expected.
 */
export function sumWater(
  days: readonly DayPrecipitation[],
  today: CalendarDate,
): Watering {
  const first = addDays(today, -PAST_DAYS_BEFORE_TODAY);
  const last = addDays(today, COMING_DAYS_AFTER_TODAY);
  const relevant = days.filter(({ date }) => date >= first && date <= last);
  const past = relevant.flatMap(({ observed }) => observed ?? []);
  const unreported = relevant.filter(
    ({ date, expected }) => date < today && expected !== null,
  );
  const coming = relevant.filter(({ date }) => date >= today);
  const unknown = relevant.filter(
    (day) => isPastUnknown(day) || isForecastUnknown(day),
  );
  return {
    past: {
      waterMm: sumKnown(past),
      unknownDays: relevant.filter(isPastUnknown).length,
    },
    unreported: unreported.length > 0 ? sumForecast(unreported) : null,
    expected: sumForecast(coming),
    unknownDays: unknown.length,
  };
}

export function compareWithTarget(
  { past, unreported, expected, unknownDays }: Watering,
  targetMm: number,
): TargetComparison {
  if (targetMm - past.waterMm < ROUNDING_ERROR_MM) {
    return { result: "reached" };
  }
  const forecastMm = (unreported?.waterMm ?? 0) + expected.waterMm;
  const missingMm = targetMm - past.waterMm - forecastMm;
  if (missingMm < ROUNDING_ERROR_MM) {
    return { result: "reachedByForecast" };
  }
  if (unknownDays > 0) {
    return { result: "unknown" };
  }
  return { result: "short", missingMm };
}
