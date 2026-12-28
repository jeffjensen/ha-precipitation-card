/**
 * Tests the amounts of each day: what fell, what the forecast adds, and what is
 * unknown.
 */
import { describe, expect, it } from "vitest";

import { dailyPrecipitation } from "../src/daily-totals";
import type { HourlyWeather, Readings } from "../src/precipitation";

const TIME_ZONE = "America/Detroit";
const TODAY = "2026-12-25";
const YESTERDAY = "2026-12-24";
const TOMORROW = "2026-12-26";
/** 14:00 at the location. */
const NOW = new Date("2026-12-25T19:00:00Z");
const HOUR_MS = 3_600_000;

const COLD = -5;
const WARM = 10;
const COLDEST_RAIN_C = -5;

interface Weather {
  readonly waterMm: number | null;
  readonly temperatureC: number | null;
}

/** In these tests, it rains at 2°C or warmer. */
function kindOf({ temperatureC }: Weather): HourlyWeather["kind"] {
  if (temperatureC === null) {
    return null;
  }
  return temperatureC < 2 ? "snow" : "rain";
}

/** Repeats the same weather for a number of hours. */
function hoursFrom(
  start: string,
  count: number,
  weather: Weather,
): HourlyWeather[] {
  const first = new Date(start).getTime();
  return Array.from({ length: count }, (_, index) => ({
    start: new Date(first + index * HOUR_MS),
    ...weather,
    kind: kindOf(weather),
  }));
}

const EMPTY: Readings = {
  timeZone: TIME_ZONE,
  observedUntil: NOW,
  observedHours: [],
  observedWaterMm: new Map(),
  measuredSnowCm: new Map(),
  forecastHours: [],
};

const UNKNOWN = {
  waterMm: null,
  knownWaterMm: 0,
  rainMm: null,
  snowCm: null,
  snowIsMeasured: false,
};

/** Calculates a single day. */
function calculateDay(
  date: string,
  readings: Partial<Readings>,
  now = NOW,
  refreshHours = 1,
) {
  const [yesterday, today, tomorrow] = dailyPrecipitation(
    { ...EMPTY, ...readings },
    now,
    { daysBack: 1, daysAhead: 1 },
    COLDEST_RAIN_C,
    refreshHours,
  );
  const days = [yesterday, today, tomorrow];
  const day = days.find((candidate) => candidate?.date === date);
  if (!day) {
    throw new Error(`Found no day ${date}`);
  }
  return day;
}

describe("dailyPrecipitation", () => {
  it("returns the past days, today, and the days ahead in order", () => {
    const days = dailyPrecipitation(
      EMPTY,
      NOW,
      {
        daysBack: 2,
        daysAhead: 1,
      },
      COLDEST_RAIN_C,
      1,
    );

    expect(days.map(({ date }) => date)).toEqual([
      "2026-12-23",
      YESTERDAY,
      TODAY,
      TOMORROW,
    ]);
  });

  it("adds up the hours of a past day at the location", () => {
    const day = calculateDay(YESTERDAY, {
      // One hour more on each side belongs to the days next to it.
      observedHours: hoursFrom("2026-12-24T04:00:00Z", 26, {
        waterMm: 0.5,
        temperatureC: WARM,
      }),
    });

    expect(day.observed?.waterMm).toBeCloseTo(12);
    expect(day.observed?.rainMm).toBeCloseTo(12);
    expect(day.observed?.snowCm).toBe(0);
    expect(day.expected).toBeNull();
  });

  it("uses the daily total instead of the hours, and splits it by them", () => {
    const day = calculateDay(YESTERDAY, {
      observedHours: [
        ...hoursFrom("2026-12-24T05:00:00Z", 12, {
          waterMm: 1,
          temperatureC: WARM,
        }),
        ...hoursFrom("2026-12-24T17:00:00Z", 12, {
          waterMm: 1,
          temperatureC: COLD,
        }),
      ],
      observedWaterMm: new Map([[YESTERDAY, 10]]),
    });

    expect(day.observed?.waterMm).toBe(10);
    expect(day.observed?.rainMm).toBeCloseTo(5);
    // At -5°C (23°F), 5 mm of water makes 15 times as much snow.
    expect(day.observed?.snowCm).toBeCloseTo(7.5);
    expect(day.observed?.snowIsMeasured).toBe(false);
  });

  it("splits a daily total by the temperatures of hours without water", () => {
    const day = calculateDay(YESTERDAY, {
      observedHours: [
        ...hoursFrom("2026-12-24T05:00:00Z", 12, {
          waterMm: null,
          temperatureC: WARM,
        }),
        ...hoursFrom("2026-12-24T17:00:00Z", 12, {
          waterMm: null,
          temperatureC: COLD,
        }),
      ],
      observedWaterMm: new Map([[YESTERDAY, 10]]),
    });

    expect(day.observed?.rainMm).toBeCloseTo(5);
    expect(day.observed?.snowCm).toBeCloseTo(7.5);
  });

  it("splits a daily total only by the temperatures of its own day", () => {
    const day = calculateDay(YESTERDAY, {
      observedHours: [
        ...hoursFrom("2026-12-23T05:00:00Z", 24, {
          waterMm: 0,
          temperatureC: WARM,
        }),
        ...hoursFrom("2026-12-24T05:00:00Z", 24, {
          waterMm: 0,
          temperatureC: COLD,
        }),
      ],
      observedWaterMm: new Map([[YESTERDAY, 10]]),
    });

    expect(day.observed?.rainMm).toBe(0);
    expect(day.observed?.snowCm).toBeCloseTo(15);
  });

  it("splits the water of an hour that is only partly in the day", () => {
    // The day begins at 20:30 UTC, in the middle of the warm hour.
    const day = calculateDay(YESTERDAY, {
      timeZone: "Asia/Tehran",
      observedHours: [
        ...hoursFrom("2026-12-23T20:00:00Z", 1, {
          waterMm: 2,
          temperatureC: WARM,
        }),
        ...hoursFrom("2026-12-23T21:00:00Z", 24, {
          waterMm: 0.25,
          temperatureC: COLD,
        }),
      ],
      observedWaterMm: new Map([[YESTERDAY, 13.75]]),
    });

    // 1 mm of rain and 5.875 mm of melted snow, doubled to the daily total.
    expect(day.observed?.rainMm).toBeCloseTo(2);
    expect(day.observed?.snowCm).toBeCloseTo(17.625);
  });

  it("replaces the snow estimate with a report, but not the water", () => {
    const day = calculateDay(YESTERDAY, {
      observedHours: hoursFrom("2026-12-24T05:00:00Z", 24, {
        waterMm: 0.5,
        temperatureC: COLD,
      }),
      measuredSnowCm: new Map([[YESTERDAY, 12.7]]),
    });

    expect(day.observed).toMatchObject({
      waterMm: 12,
      rainMm: 0,
      snowCm: 12.7,
      snowIsMeasured: true,
    });
  });

  it("counts all water as rain when the report says that no snow fell", () => {
    // Freezing rain is as cold as snow, so the temperature alone is wrong.
    const day = calculateDay(YESTERDAY, {
      observedHours: hoursFrom("2026-12-24T05:00:00Z", 24, {
        waterMm: 0.5,
        temperatureC: COLD,
      }),
      measuredSnowCm: new Map([[YESTERDAY, 0]]),
    });

    expect(day.observed).toEqual({
      waterMm: 12,
      knownWaterMm: 12,
      rainMm: 12,
      snowCm: 0,
      snowIsMeasured: true,
    });
  });

  /** 12 mm of water: first hours for rain at 2°C, then for snow at 1°C. */
  function reportSnow(rainHours: number, snowCm: number) {
    const start = "2026-12-24T05:00:00Z";
    const change = new Date(new Date(start).getTime() + rainHours * HOUR_MS);
    return calculateDay(YESTERDAY, {
      observedHours: [
        ...hoursFrom(start, rainHours, { waterMm: 0.5, temperatureC: 2 }),
        ...hoursFrom(change.toISOString(), 24 - rainHours, {
          waterMm: 0.5,
          temperatureC: 1,
        }),
      ],
      measuredSnowCm: new Map([[YESTERDAY, snowCm]]),
    });
  }

  it.each([
    [24, 10, 2],
    [23, 10, 2],
    [24, 2, 10],
    [12, 7, 5],
    [12, 13, 0],
  ])(
    "takes reported snow out of the rain when the estimate had less (%i h, %f cm)",
    (rainHours, snowCm, rainMm) => {
      const { observed } = reportSnow(rainHours, snowCm);

      expect(observed?.waterMm).toBeCloseTo(12);
      expect(observed?.snowCm).toBe(snowCm);
      expect(observed?.rainMm).toBeCloseTo(rainMm);
    },
  );

  it("keeps the rain when the report equals the estimate, or is below it", () => {
    expect(reportSnow(12, 6).observed?.rainMm).toBeCloseTo(6);
    expect(reportSnow(12, 3).observed?.rainMm).toBeCloseTo(6);
  });

  it.each([
    [0, 12],
    [0.1, 11.8],
    [1, 10],
    [3, 6],
    [6, 0],
  ])(
    "leaves the rain that the reported snow cannot hold (%f cm)",
    (snowCm, rainMm) => {
      // Freezing rain with a little snow: the estimate is all snow.
      const { observed } = calculateDay(YESTERDAY, {
        observedHours: hoursFrom("2026-12-24T05:00:00Z", 24, {
          waterMm: 0.5,
          temperatureC: -1,
        }),
        measuredSnowCm: new Map([[YESTERDAY, snowCm]]),
      });

      expect(observed?.waterMm).toBeCloseTo(12);
      expect(observed?.snowCm).toBe(snowCm);
      expect(observed?.rainMm).toBeCloseTo(rainMm);
    },
  );

  it.each([0, 0.1, 1])(
    "does not count the water of a very cold day as rain (%f cm)",
    (snowCm) => {
      // The report misses some snow then, because rain is not possible.
      const { observed } = calculateDay(YESTERDAY, {
        observedHours: hoursFrom("2026-12-24T05:00:00Z", 24, {
          waterMm: 0.5,
          temperatureC: -10,
        }),
        measuredSnowCm: new Map([[YESTERDAY, snowCm]]),
      });

      expect(observed?.waterMm).toBeCloseTo(12);
      expect(observed?.snowCm).toBe(snowCm);
      expect(observed?.rainMm).toBe(0);
    },
  );

  it("does not believe in rain that is colder than the coldest rain", () => {
    // The weather model can name rain in any air.
    const hours = hoursFrom("2026-12-24T05:00:00Z", 24, {
      waterMm: 0.5,
      temperatureC: -10,
    });
    const { observed } = calculateDay(YESTERDAY, {
      observedHours: hours.map((hour) => ({ ...hour, kind: "rain" as const })),
      measuredSnowCm: new Map([[YESTERDAY, 1]]),
    });

    expect(observed?.rainMm).toBe(0);
  });

  it("counts only the hours that are warm enough for freezing rain", () => {
    const { observed } = calculateDay(YESTERDAY, {
      observedHours: [
        ...hoursFrom("2026-12-24T05:00:00Z", 12, {
          waterMm: 0.5,
          temperatureC: -10,
        }),
        ...hoursFrom("2026-12-24T17:00:00Z", 12, {
          waterMm: 0.5,
          temperatureC: -1,
        }),
      ],
      measuredSnowCm: new Map([[YESTERDAY, 0]]),
    });

    expect(observed?.rainMm).toBeCloseTo(6);
  });

  it.each([
    [5, 7],
    [20, 0],
  ])(
    "calculates the rain from a report of %f cm when no hour has a temperature",
    (snowCm, rainMm) => {
      const { observed } = calculateDay(YESTERDAY, {
        observedWaterMm: new Map([[YESTERDAY, 12]]),
        measuredSnowCm: new Map([[YESTERDAY, snowCm]]),
      });

      expect(observed?.snowCm).toBe(snowCm);
      // An unknown amount would count as close to 0.
      expect(observed?.rainMm).not.toBeNull();
      expect(observed?.rainMm).toBeCloseTo(rainMm);
    },
  );

  it("shows a snow report even when the water is unknown", () => {
    const day = calculateDay(YESTERDAY, {
      measuredSnowCm: new Map([[YESTERDAY, 0]]),
    });

    expect(day.observed).toEqual({
      ...UNKNOWN,
      snowCm: 0,
      snowIsMeasured: true,
    });
  });

  it("waits for the day to end before it uses a snow report", () => {
    const day = calculateDay(TODAY, {
      observedWaterMm: new Map([[TODAY, 0]]),
      measuredSnowCm: new Map([[TODAY, 12.7]]),
    });

    expect(day.observed?.snowCm).toBe(0);
    expect(day.observed?.snowIsMeasured).toBe(false);
  });

  it("does not take a missing hour for a dry hour", () => {
    const hours = hoursFrom("2026-12-24T05:00:00Z", 24, {
      waterMm: 0.5,
      temperatureC: WARM,
    });
    const [first, ...others] = hours;
    if (!first) {
      throw new Error("Found no hours");
    }

    const absent = calculateDay(YESTERDAY, { observedHours: others });
    const unreported = calculateDay(YESTERDAY, {
      observedHours: [{ ...first, waterMm: null }, ...others],
    });

    // The other 23 hours are known, so at least their water fell.
    const partlyKnown = { ...UNKNOWN, knownWaterMm: 11.5 };
    expect(absent.observed).toEqual(partlyKnown);
    expect(unreported.observed).toEqual(partlyKnown);
  });

  it("knows the whole water of a day that has a daily total", () => {
    const day = calculateDay(YESTERDAY, {
      observedWaterMm: new Map([[YESTERDAY, 10]]),
    });

    expect(day.observed?.knownWaterMm).toBe(10);
  });

  it("adds only the remaining hours of the forecast to today", () => {
    const weather = { waterMm: 1, temperatureC: WARM };
    const day = calculateDay(TODAY, {
      observedHours: hoursFrom("2026-12-25T05:00:00Z", 14, weather),
      forecastHours: hoursFrom("2026-12-25T05:00:00Z", 48, weather),
    });

    expect(day.observed?.waterMm).toBeCloseTo(14);
    expect(day.expected?.waterMm).toBeCloseTo(10);
  });

  it("counts the forecast hour that has begun by its remaining part", () => {
    const day = calculateDay(TODAY, {
      observedUntil: new Date("2026-12-25T19:45:00Z"),
      forecastHours: hoursFrom("2026-12-25T19:00:00Z", 10, {
        waterMm: 1,
        temperatureC: WARM,
      }),
    });

    expect(day.expected?.waterMm).toBeCloseTo(9.25);
  });

  it("has no empty part when the observations end at midnight", () => {
    const observedUntil = new Date("2026-12-25T05:00:00Z");

    expect(calculateDay(YESTERDAY, { observedUntil }).expected).toBeNull();
    expect(calculateDay(TODAY, { observedUntil }).observed).toBeNull();
  });

  it("accepts an end of the observations with seconds", () => {
    // The parts of an hour add up to a tiny bit less than these 65 seconds.
    const day = calculateDay(TODAY, {
      observedUntil: new Date("2026-12-25T05:01:05Z"),
      observedHours: hoursFrom("2026-12-25T05:00:00Z", 1, {
        waterMm: 1,
        temperatureC: WARM,
      }),
    });

    expect(day.observed?.waterMm).toBeCloseTo(65 / 3600);
  });

  describe("when the observations end some time ago", () => {
    const weather = { waterMm: 1, temperatureC: WARM };

    /** Two days with 1 mm in each hour, of which some are observed. */
    function readUntil(observedUntil: string): Partial<Readings> {
      const start = "2026-12-24T05:00:00Z";
      const end = new Date(observedUntil);
      const hours = hoursFrom(start, 72, weather);
      return {
        observedUntil: end,
        observedHours: hours.filter((hour) => hour.start < end),
        forecastHours: hours.filter((hour) => hour.start >= end),
      };
    }

    it("fills the end of yesterday from the forecast after midnight", () => {
      // 0:59 at the location, and the observations end at 23:00.
      const now = new Date("2026-12-25T05:59:00Z");
      const day = calculateDay(
        YESTERDAY,
        readUntil("2026-12-25T04:00:00Z"),
        now,
      );

      expect(day.observed?.waterMm).toBeCloseTo(23);
      expect(day.expected?.waterMm).toBeCloseTo(1);
      expect(day.hasGap).toBe(false);
    });

    it("counts the forecast of an hour for two hours after its end", () => {
      const readings = readUntil("2026-12-25T17:00:00Z");
      const lastMinute = new Date("2026-12-25T19:59:59Z");
      const later = new Date("2026-12-25T20:00:00Z");

      const before = calculateDay(TODAY, readings, lastMinute);
      const after = calculateDay(TODAY, readings, later);

      expect(before.observed?.waterMm).toBeCloseTo(12);
      expect(before.expected?.waterMm).toBeCloseTo(12);
      expect(before.hasGap).toBe(false);
      expect(after.observed?.waterMm).toBeCloseTo(12);
      expect(after.expected?.waterMm).toBeCloseTo(11);
      expect(after.hasGap).toBe(true);
    });

    it("counts it for longer when the card loads new weather less often", () => {
      const readings = readUntil("2026-12-25T10:00:00Z");
      const lastMinute = new Date("2026-12-25T17:59:59Z");
      const later = new Date("2026-12-25T18:00:00Z");

      const before = calculateDay(TODAY, readings, lastMinute, 6);
      const after = calculateDay(TODAY, readings, later, 6);

      expect(before.expected?.waterMm).toBeCloseTo(19);
      expect(before.hasGap).toBe(false);
      expect(after.expected?.waterMm).toBeCloseTo(18);
      expect(after.hasGap).toBe(true);
    });

    it("has a gap in yesterday after one hour of observations", () => {
      const readings = readUntil("2026-12-24T06:00:00Z");

      const yesterday = calculateDay(YESTERDAY, readings);
      const today = calculateDay(TODAY, readings);
      const tomorrow = calculateDay(TOMORROW, readings);

      expect(yesterday.observed?.waterMm).toBeCloseTo(1);
      expect(yesterday.expected).toBeNull();
      expect(yesterday.hasGap).toBe(true);
      // It is 14:00, so the forecast counts from 12:00.
      expect(today.observed).toBeNull();
      expect(today.expected?.waterMm).toBeCloseTo(12);
      expect(today.hasGap).toBe(true);
      expect(tomorrow.expected?.waterMm).toBeCloseTo(24);
      expect(tomorrow.hasGap).toBe(false);
    });

    it("has no gap in a day before the end of the observations", () => {
      const day = calculateDay(YESTERDAY, readUntil("2026-12-25T10:00:00Z"));

      expect(day.observed?.waterMm).toBeCloseTo(24);
      expect(day.hasGap).toBe(false);
    });

    it("knows nothing about a day that is only a gap", () => {
      const day = calculateDay(YESTERDAY, readUntil("2026-12-24T05:00:00Z"));

      expect(day).toEqual({
        date: YESTERDAY,
        observed: null,
        expected: null,
        hasGap: true,
      });
    });

    it("has no gap when the clock of the computer is behind", () => {
      const now = new Date("2026-12-25T10:00:00Z");
      const day = calculateDay(TODAY, readUntil("2026-12-25T17:00:00Z"), now);

      expect(day.observed?.waterMm).toBeCloseTo(12);
      expect(day.expected?.waterMm).toBeCloseTo(12);
      expect(day.hasGap).toBe(false);
    });
  });

  it("splits the forecast of a coming day", () => {
    const day = calculateDay(TOMORROW, {
      forecastHours: [
        ...hoursFrom("2026-12-26T05:00:00Z", 6, {
          waterMm: 1,
          temperatureC: WARM,
        }),
        ...hoursFrom("2026-12-26T11:00:00Z", 18, {
          waterMm: 0.5,
          temperatureC: COLD,
        }),
      ],
    });

    expect(day.observed).toBeNull();
    expect(day.expected?.waterMm).toBeCloseTo(15);
    expect(day.expected?.rainMm).toBeCloseTo(6);
    expect(day.expected?.snowCm).toBeCloseTo(13.5);
  });

  it("does not show a day that the forecast covers only in part", () => {
    const day = calculateDay(TOMORROW, {
      forecastHours: hoursFrom("2026-12-26T05:00:00Z", 12, {
        waterMm: 1,
        temperatureC: WARM,
      }),
    });

    expect(day.expected).toEqual({ ...UNKNOWN, knownWaterMm: 12 });
  });

  it.each([
    ["2026-03-08", "2026-03-08T05:00:00Z", 23],
    ["2026-11-01", "2026-11-01T04:00:00Z", 25],
  ])(
    "needs every hour of %s, when the clock changes",
    (_date, start, count) => {
      const calculate = (hourCount: number) => {
        const readings: Readings = {
          ...EMPTY,
          observedUntil: new Date(new Date(start).getTime() + 30 * HOUR_MS),
          observedHours: hoursFrom(start, hourCount, {
            waterMm: 1,
            temperatureC: WARM,
          }),
        };
        const range = { daysBack: 0, daysAhead: 0 };
        const now = new Date(start);
        const [day] = dailyPrecipitation(
          readings,
          now,
          range,
          COLDEST_RAIN_C,
          1,
        );
        return day?.observed?.waterMm;
      };

      expect(calculate(count)).toBeCloseTo(count);
      expect(calculate(count - 1)).toBeNull();
    },
  );
});
