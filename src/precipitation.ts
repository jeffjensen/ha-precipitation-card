/**
 * The weather data that the card works with, whichever service it comes from.
 * Water is rain plus melted snow, and snow is the depth of the new snow.
 *
 * A `null` amount is unknown. It is never 0, because a missing report does not
 * mean that nothing fell.
 */
import type { CalendarDate } from "./calendar";

/** Snow includes ice pellets, and rain includes freezing rain. */
export type PrecipitationKind = "rain" | "snow";

/** The weather of the hour that begins at `start`. */
export interface HourlyWeather {
  readonly start: Date;
  readonly waterMm: number | null;
  /** The air temperature at `start`. */
  readonly temperatureC: number | null;
  /** What the water of the hour falls as, or `null` when nobody can tell. */
  readonly kind: PrecipitationKind | null;
}

/**
 * Everything that the card needs to know to calculate its days. The card does
 * not check these rules, so whoever provides the readings must keep them.
 */
export interface Readings {
  /** The time zone of the location, which decides when each day begins. */
  readonly timeZone: string;
  /**
   * The end of the observations. The forecast counts from here, until the
   * readings are too old for that.
   */
  readonly observedUntil: Date;
  /** Each hour appears only once. */
  readonly observedHours: readonly HourlyWeather[];
  /**
   * Daily totals of water, which replace the sum of the observed hours. A total
   * covers its day until `observedUntil`, and nothing after that.
   */
  readonly observedWaterMm: ReadonlyMap<CalendarDate, number>;
  /** Daily reports of new snow, which replace the estimate. */
  readonly measuredSnowCm: ReadonlyMap<CalendarDate, number>;
  /**
   * Each hour appears only once, and the first begins at `observedUntil` or
   * earlier.
   */
  readonly forecastHours: readonly HourlyWeather[];
}

/** The precipitation of a day, or of a part of it. */
export interface Amounts {
  readonly waterMm: number | null;
  /** The water of the hours that have a report. At least this much fell. */
  readonly knownWaterMm: number;
  readonly rainMm: number | null;
  readonly snowCm: number | null;
  /** Whether someone measured the snow. Otherwise, it is an estimate. */
  readonly snowIsMeasured: boolean;
}

/** One day of the chart. */
export interface DayPrecipitation {
  readonly date: CalendarDate;
  /** What fell, or `null` when the observations end before the day. */
  readonly observed: Amounts | null;
  /** What the forecast adds, or `null` when the whole day is over. */
  readonly expected: Amounts | null;
  /**
   * Whether the day has hours between both parts. They are over, but the
   * readings are too old to tell what fell, so the day is unknown.
   */
  readonly hasGap: boolean;
}
