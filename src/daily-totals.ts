/**
 * Calculates the precipitation of each day from the readings: what fell until
 * the observations end, and what the forecast adds after that.
 */
import { type CalendarDate, addDays, startOfDay } from "./calendar";
import type {
  Amounts,
  DayPrecipitation,
  HourlyWeather,
  Readings,
} from "./precipitation";
import {
  mostRainMm,
  mostSnowWaterMm,
  snowWaterMm,
  splitWater,
} from "./rain-snow-split";

const HOUR_MS = 3_600_000;

/** How many days to calculate before and after today. */
export interface DayRange {
  readonly daysBack: number;
  readonly daysAhead: number;
}

/** A time from `start` up to, but not including, `end`. */
interface Period {
  readonly start: number;
  readonly end: number;
}

/** The part of an hour that is inside a period, from 0 to 1. */
function shareInside(period: Period, hour: HourlyWeather): number {
  const hourStart = hour.start.getTime();
  const start = Math.max(period.start, hourStart);
  const end = Math.min(period.end, hourStart + HOUR_MS);
  return Math.max(0, end - start) / HOUR_MS;
}

/** What the hours say about a period. */
interface PeriodWeather {
  /** The hours, with only the water that belongs to the period. */
  readonly hours: readonly HourlyWeather[];
  /** The sum of the water, or `null` when a part of the period has none. */
  readonly waterMm: number | null;
  /** The sum of the water, whether or not a part of the period has none. */
  readonly knownWaterMm: number;
}

function weatherOf(
  period: Period,
  allHours: readonly HourlyWeather[],
): PeriodWeather {
  const hours: HourlyWeather[] = [];
  let reportedMs = 0;
  let waterMm = 0;
  for (const hour of allHours) {
    const share = shareInside(period, hour);
    if (share === 0) {
      continue;
    }
    if (hour.waterMm === null) {
      hours.push(hour);
      continue;
    }
    const hourWaterMm = hour.waterMm * share;
    hours.push({ ...hour, waterMm: hourWaterMm });
    reportedMs += share * HOUR_MS;
    waterMm += hourWaterMm;
  }

  const isComplete = Math.round(reportedMs) >= period.end - period.start;
  return {
    hours,
    waterMm: isComplete ? waterMm : null,
    knownWaterMm: waterMm,
  };
}

/** Splits the water of a period, which a daily total can replace. */
function estimateAmounts(
  { hours, knownWaterMm }: PeriodWeather,
  waterMm: number | null,
): Amounts {
  const { rainMm, snowCm } =
    waterMm === null
      ? { rainMm: null, snowCm: null }
      : splitWater(waterMm, hours);
  return {
    waterMm,
    knownWaterMm: waterMm ?? knownWaterMm,
    rainMm,
    snowCm,
    snowIsMeasured: false,
  };
}

/**
 * Replaces the estimated snow. The water stays the same, and the rain is what
 * the snow leaves of it, so it is all rain when no snow fell in air that is
 * warm enough for rain.
 */
function useSnowReport(
  estimate: Amounts,
  snowCm: number,
  hours: readonly HourlyWeather[],
  coldestRainC: number,
): Amounts {
  const report = { ...estimate, snowCm, snowIsMeasured: true };
  const { waterMm } = estimate;
  if (waterMm === null) {
    return report;
  }
  // The estimate can take wet snow for rain, and freezing rain for snow. So the
  // rain is at most what usual snow leaves, and at least what wet snow leaves.
  const mostMm = Math.max(0, waterMm - snowWaterMm(snowCm));
  const leastMm = Math.max(0, waterMm - mostSnowWaterMm(snowCm));
  // When it is too cold for rain, the station missed some of the snow.
  const possibleMm = mostRainMm(waterMm, hours, coldestRainC) ?? leastMm;
  const lowerLimitMm = Math.min(leastMm, possibleMm);
  // Without a temperature, there is no estimate of the rain.
  const estimatedMm = estimate.rainMm ?? mostMm;
  const rainMm = Math.min(Math.max(estimatedMm, lowerLimitMm), mostMm);
  return { ...report, rainMm };
}

function calculateDay(
  date: CalendarDate,
  readings: Readings,
  coldestRainC: number,
): DayPrecipitation {
  const { timeZone } = readings;
  const start = startOfDay(date, timeZone).getTime();
  const end = startOfDay(addDays(date, 1), timeZone).getTime();
  const observedUntil = readings.observedUntil.getTime();
  const past: Period = { start, end: Math.min(end, observedUntil) };
  const future: Period = { start: Math.max(start, observedUntil), end };

  let observed: Amounts | null = null;
  if (past.end > past.start) {
    const weather = weatherOf(past, readings.observedHours);
    const waterMm = readings.observedWaterMm.get(date) ?? weather.waterMm;
    observed = estimateAmounts(weather, waterMm);

    // A report covers the whole day, so it says nothing before the day ends.
    const measuredSnowCm = readings.measuredSnowCm.get(date);
    if (measuredSnowCm !== undefined && past.end === end) {
      observed = useSnowReport(
        observed,
        measuredSnowCm,
        weather.hours,
        coldestRainC,
      );
    }
  }

  let expected: Amounts | null = null;
  if (future.end > future.start) {
    const weather = weatherOf(future, readings.forecastHours);
    expected = estimateAmounts(weather, weather.waterMm);
  }

  return { date, observed, expected };
}

/**
 * Calculates every day of a range, from the oldest to the last.
 *
 * @param today the date at the location
 * @param coldestRainC the coldest hour that can have rain, for the days on
 *   which a station reports less snow than the water would make
 */
export function dailyPrecipitation(
  readings: Readings,
  today: CalendarDate,
  range: DayRange,
  coldestRainC: number,
): DayPrecipitation[] {
  const count = range.daysBack + 1 + range.daysAhead;
  const first = addDays(today, -range.daysBack);
  return Array.from({ length: count }, (_, index) => {
    const date = addDays(first, index);
    return calculateDay(date, readings, coldestRainC);
  });
}
