/**
 * Tests what the snow of a day would be as rain, and its rain as snow.
 */
import { describe, expect, it } from "vitest";

import { dailyPrecipitation } from "../src/daily-totals";
import { rainAsSnowCm, snowAsRainMm } from "../src/equivalents";
import type { Amounts, DayPrecipitation } from "../src/precipitation";
import { SAMPLE_NOW, SAMPLE_READINGS } from "./sample-readings";

function amounts(partial: Partial<Amounts>): Amounts {
  return {
    waterMm: 0,
    knownWaterMm: 0,
    rainMm: 0,
    snowCm: 0,
    snowIsMeasured: false,
    ...partial,
  };
}

function day(
  observed: Partial<Amounts> | null,
  expected: Partial<Amounts> | null = null,
  hasGap = false,
): DayPrecipitation {
  return {
    date: "2026-12-25",
    observed: observed && amounts(observed),
    expected: expected && amounts(expected),
    hasGap,
  };
}

describe("snowAsRainMm", () => {
  it("is the water that is not rain, whatever the depth of the snow", () => {
    const fluffy = day({ waterMm: 5, rainMm: 1, snowCm: 8 });
    const wet = day({ waterMm: 5, rainMm: 1, snowCm: 2 });

    expect(snowAsRainMm(fluffy)).toBe(4);
    expect(snowAsRainMm(wet)).toBe(4);
  });

  it("adds what fell today and the forecast", () => {
    const today = day({ waterMm: 2, snowCm: 3 }, { waterMm: 5, snowCm: 6 });

    expect(snowAsRainMm(today)).toBe(7);
  });

  it.each([
    ["no water", { waterMm: 0, rainMm: 0 }],
    ["unknown water", { waterMm: null, rainMm: null }],
    ["unknown rain", { waterMm: 9, rainMm: null }],
  ])("uses the usual ratio for a snow report with %s", (_name, water) => {
    const report = day({ ...water, snowCm: 5, snowIsMeasured: true });

    expect(snowAsRainMm(report)).toBe(5);
  });

  it("is the water of a day too cold for rain when a station reports 0", () => {
    const report = { snowCm: 0, snowIsMeasured: true };

    expect(snowAsRainMm(day({ ...report, waterMm: 9 }))).toBe(9);
    expect(snowAsRainMm(day({ ...report, waterMm: 9, rainMm: 7 }))).toBe(2);
    expect(snowAsRainMm(day({ ...report, waterMm: null, rainMm: null }))).toBe(
      0,
    );
  });

  it("is exactly 0 without snow, although the rain is a rounded sum", () => {
    const rainy = day({ waterMm: 0.3, rainMm: 0.3 - 1e-16 });

    expect(snowAsRainMm(rainy)).toBe(0);
  });

  it.each([
    ["the past", day({ snowCm: null })],
    ["a part of today", day({ snowCm: null }, { waterMm: 5, snowCm: 5 })],
    ["the hours of a gap", day({ snowCm: 5 }, { snowCm: 5 }, true)],
    ["a day that is only a gap", day(null, null, true)],
  ])("is unknown when the snow of %s is", (_name, unknown) => {
    expect(snowAsRainMm(unknown)).toBeNull();
  });

  it("agrees with the water of every sample day", () => {
    const days = dailyPrecipitation(
      SAMPLE_READINGS,
      SAMPLE_NOW,
      {
        daysBack: 10,
        daysAhead: 7,
      },
      -5,
      1,
    );

    for (const sampleDay of days) {
      const { observed, expected } = sampleDay;
      const parts = [observed, expected].flatMap((part) => part ?? []);
      const sumOf = (read: (part: Amounts) => number | null) =>
        parts.reduce((sum, part) => sum + (read(part) ?? Number.NaN), 0);
      const melted = snowAsRainMm(sampleDay);

      expect(
        (melted ?? Number.NaN) + sumOf(({ rainMm }) => rainMm),
      ).toBeCloseTo(sumOf(({ waterMm }) => waterMm));
    }
  });
});

describe("rainAsSnowCm", () => {
  it("is ten times as deep as the rain", () => {
    expect(rainAsSnowCm(day({ rainMm: 25 }))).toBe(25);
  });

  it("adds what fell today and the forecast", () => {
    expect(rainAsSnowCm(day({ rainMm: 2 }, { rainMm: 5 }))).toBe(7);
  });

  it("is unknown when a part of the rain is", () => {
    expect(rainAsSnowCm(day({ rainMm: 2 }, { rainMm: null }))).toBeNull();
    expect(rainAsSnowCm(day({ rainMm: 2 }, null, true))).toBeNull();
  });
});
