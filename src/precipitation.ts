/**
 * The weather data that the card works with, whichever service it comes from.
 * Water is rain plus melted snow, and snow is the depth of the new snow.
 *
 * A `null` amount is unknown. It is never 0, because a missing report does not
 * mean that nothing fell.
 */

/** The weather of the hour that begins at `start`. */
export interface HourlyWeather {
  readonly start: Date;
  readonly waterMm: number | null;
  readonly temperatureC: number | null;
}
