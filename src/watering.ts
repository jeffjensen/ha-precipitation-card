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

function sumDays(amounts: readonly Amounts[]): WaterSum {
  const unknown = amounts.filter(({ waterMm }) => waterMm === null);
  return {
    waterMm: amounts.reduce((sum, { knownWaterMm }) => sum + knownWaterMm, 0),
    unknownDays: unknown.length,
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
  const expected = relevant.flatMap((day) => day.expected ?? []);
  const unknown = relevant.filter(
    (day) => day.observed?.waterMm === null || day.expected?.waterMm === null,
  );
  return {
    past: sumDays(past),
    expected: sumDays(expected),
    unknownDays: unknown.length,
  };
}

export function compareWithTarget(
  { past, expected, unknownDays }: Watering,
  targetMm: number,
): TargetComparison {
  if (targetMm - past.waterMm < ROUNDING_ERROR_MM) {
    return { result: "reached" };
  }
  const missingMm = targetMm - past.waterMm - expected.waterMm;
  if (missingMm < ROUNDING_ERROR_MM) {
    return { result: "reachedByForecast" };
  }
  if (unknownDays > 0) {
    return { result: "unknown" };
  }
  return { result: "short", missingMm };
}
