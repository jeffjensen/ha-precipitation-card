/**
 * Finds the high and the low temperature of each day: of the hours that are
 * over, and of the forecast for the others.
 */
import { type CalendarDate, addDays, startOfDay } from "./calendar";
import { type Period, shareInside } from "./daily-totals";
import type { HourlyWeather, Readings } from "./precipitation";

const HOUR_MS = 3_600_000;

export interface DayTemperature {
  readonly highC: number;
  readonly lowC: number;
}

/** The temperature of an hour, and how much of the hour is in the day. */
interface TemperatureSpan {
  readonly temperatureC: number;
  readonly lengthMs: number;
}

function spansInside(
  period: Period,
  hours: readonly HourlyWeather[],
): TemperatureSpan[] {
  return hours.flatMap((hour) => {
    const { temperatureC } = hour;
    const lengthMs = shareInside(period, hour) * HOUR_MS;
    return temperatureC === null || lengthMs === 0
      ? []
      : [{ temperatureC, lengthMs }];
  });
}

/**
 * Returns the high and the low of a whole day, or `null` when a part of the day
 * has no temperature, because that part can have the highest or the lowest one.
 *
 * @param forecastFrom the moment from which the forecast counts
 */
export function temperatureOfDay(
  date: CalendarDate,
  readings: Readings,
  forecastFrom: Date,
): DayTemperature | null {
  const { timeZone, observedUntil, observedHours, forecastHours } = readings;
  const start = startOfDay(date, timeZone).getTime();
  const end = startOfDay(addDays(date, 1), timeZone).getTime();
  const past = { start, end: Math.min(end, observedUntil.getTime()) };
  const future = { start: Math.max(start, forecastFrom.getTime()), end };
  const spans = [
    ...spansInside(past, observedHours),
    ...spansInside(future, forecastHours),
  ];

  const knownMs = spans.reduce((sum, { lengthMs }) => sum + lengthMs, 0);
  if (Math.round(knownMs) < end - start) {
    return null;
  }
  const temperatures = spans.map(({ temperatureC }) => temperatureC);
  return {
    highC: Math.max(...temperatures),
    lowC: Math.min(...temperatures),
  };
}
