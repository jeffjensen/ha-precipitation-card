/**
 * Tests the high and the low of a day: which hours count, and when they are
 * unknown.
 */
import { describe, expect, it } from "vitest";

import { temperatureOfDay } from "../src/daily-temperatures";
import type { HourlyWeather, Readings } from "../src/precipitation";

const HOUR_MS = 3_600_000;
const YESTERDAY = "2026-12-24";
const TODAY = "2026-12-25";
const TOMORROW = "2026-12-26";
/** 14:00 at the location. */
const NOW = new Date("2026-12-25T19:00:00Z");

/** Creates one hour for each temperature. */
function hoursFrom(
  start: string,
  temperatures: readonly (number | null)[],
): HourlyWeather[] {
  const first = Date.parse(start);
  return temperatures.map((temperatureC, index) => ({
    start: new Date(first + index * HOUR_MS),
    waterMm: 0,
    temperatureC,
    kind: null,
  }));
}

/** Repeats a temperature for a number of hours. */
function steady(count: number, temperatureC: number): number[] {
  return Array.from({ length: count }, () => temperatureC);
}

function createReadings(readings: Partial<Readings>): Readings {
  return {
    timeZone: "America/Detroit",
    observedUntil: NOW,
    observedHours: [],
    observedWaterMm: new Map(),
    measuredSnowCm: new Map(),
    forecastHours: [],
    ...readings,
  };
}

describe("temperatureOfDay", () => {
  it("uses only the hours of the day at the location", () => {
    const readings = createReadings({
      // The first and the last hour belong to the days next to it.
      observedHours: hoursFrom("2026-12-24T04:00:00Z", [
        30,
        ...steady(10, 2),
        -3,
        ...steady(12, 5),
        1,
        -30,
      ]),
    });

    expect(temperatureOfDay(YESTERDAY, readings, NOW)).toEqual({
      highC: 5,
      lowC: -3,
    });
  });

  it("combines what is over today with the forecast for the rest", () => {
    const readings = createReadings({
      observedHours: hoursFrom("2026-12-25T05:00:00Z", [-8, ...steady(13, 1)]),
      forecastHours: hoursFrom("2026-12-25T19:00:00Z", [4, ...steady(9, 0)]),
    });

    expect(temperatureOfDay(TODAY, readings, NOW)).toEqual({
      highC: 4,
      lowC: -8,
    });
  });

  it("does not use the forecast for an hour that is over", () => {
    const readings = createReadings({
      observedHours: hoursFrom("2026-12-25T05:00:00Z", steady(14, 1)),
      forecastHours: hoursFrom("2026-12-25T18:00:00Z", [20, ...steady(10, 0)]),
    });

    expect(temperatureOfDay(TODAY, readings, NOW)?.highC).toBe(1);
  });

  it("uses the forecast for a coming day", () => {
    const readings = createReadings({
      forecastHours: hoursFrom("2026-12-26T05:00:00Z", [7, ...steady(23, 6)]),
    });

    expect(temperatureOfDay(TOMORROW, readings, NOW)).toEqual({
      highC: 7,
      lowC: 6,
    });
  });

  it("uses an hour whose water is unknown", () => {
    const hours = hoursFrom("2026-12-24T05:00:00Z", [9, ...steady(23, 6)]);
    const observedHours = hours.map((hour) => ({ ...hour, waterMm: null }));
    const readings = createReadings({ observedHours });

    expect(temperatureOfDay(YESTERDAY, readings, NOW)?.highC).toBe(9);
  });

  it.each([
    ["has no temperature", [null, ...steady(23, 6)]],
    ["is missing", steady(23, 6)],
  ])("is unknown when an hour %s", (_name, temperatures) => {
    const observedHours = hoursFrom("2026-12-24T05:00:00Z", temperatures);
    const readings = createReadings({ observedHours });

    expect(temperatureOfDay(YESTERDAY, readings, NOW)).toBeNull();
  });

  it("is unknown when the forecast for some hours no longer counts", () => {
    const readings = createReadings({
      observedHours: hoursFrom("2026-12-25T05:00:00Z", steady(14, 1)),
      forecastHours: hoursFrom("2026-12-25T19:00:00Z", steady(10, 0)),
    });
    const oneHourLater = new Date(NOW.getTime() + HOUR_MS);

    expect(temperatureOfDay(TODAY, readings, NOW)).not.toBeNull();
    expect(temperatureOfDay(TODAY, readings, oneHourLater)).toBeNull();
  });

  it("uses an hour in both parts when the observations end within it", () => {
    // In India, the day begins at 18:30 in UTC, and so do its hours at 30 past.
    const readings = createReadings({
      timeZone: "Asia/Kolkata",
      observedHours: hoursFrom("2026-12-24T18:30:00Z", [...steady(19, 20), 25]),
      observedUntil: new Date("2026-12-25T14:00:00Z"),
      forecastHours: hoursFrom("2026-12-25T13:30:00Z", [26, ...steady(4, 20)]),
    });
    const { observedUntil } = readings;

    expect(temperatureOfDay(TODAY, readings, observedUntil)).toEqual({
      highC: 26,
      lowC: 20,
    });
  });

  it("needs 25 hours on the day on which daylight saving time ends", () => {
    const now = new Date("2026-11-10T19:00:00Z");
    const read = (hours: number) => {
      const observedHours = hoursFrom("2026-11-01T04:00:00Z", steady(hours, 8));
      const readings = createReadings({ observedHours, observedUntil: now });
      return temperatureOfDay("2026-11-01", readings, now);
    };

    expect(read(24)).toBeNull();
    expect(read(25)).toEqual({ highC: 8, lowC: 8 });
  });
});
