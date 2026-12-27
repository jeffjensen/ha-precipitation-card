/**
 * Tests what the chart draws for each day, without a browser.
 */
import { describe, expect, it } from "vitest";

import { type Bar, createPanel } from "../src/chart-model";
import type { FrontendLocale } from "../src/home-assistant";
import type { Amounts, DayPrecipitation } from "../src/precipitation";
import { AmountFormat, type Quantity, type Units } from "../src/units";

const LOCALE: FrontendLocale = { language: "en", number_format: "language" };
const SNOW = new AmountFormat("snow", "metric", LOCALE);
const WATER = new AmountFormat("water", "metric", LOCALE);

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

function firstBar(bars: readonly Bar[]): Bar {
  const [bar] = bars;
  if (!bar) {
    throw new Error("Found no bar");
  }
  return bar;
}

describe("createPanel", () => {
  it("gives snow and rain their own axis", () => {
    const days = [day({ rainMm: 12, snowCm: 30 })];

    const snow = createPanel("snow", days, SNOW, null);
    const rain = createPanel("rain", days, WATER, null);

    expect(snow.axisLabels).toEqual(["0", "10", "20", "30"]);
    expect(snow.title).toBe("Snow (cm)");
    expect(firstBar(snow.bars).observedPercent).toBeCloseTo(100);
    expect(rain.axisLabels).toEqual(["0", "5", "10", "15"]);
    expect(rain.title).toBe("Rain (mm)");
    expect(firstBar(rain.bars).observedPercent).toBeCloseTo(80);
  });

  it.each<[Units, Quantity, string[]]>([
    ["inches", "snow", ["0", "1", "2"]],
    ["inches", "water", ["0", "0.25", "0.5"]],
    ["metric", "snow", ["0", "2.5", "5"]],
    ["metric", "water", ["0", "5", "10"]],
  ])(
    "does not let a trace fill the axis for %s of %s",
    (units, quantity, labels) => {
      const kind = quantity === "snow" ? "snow" : "rain";
      const format = new AmountFormat(quantity, units, LOCALE);
      const trace = day({ rainMm: 0.1, snowCm: 0.1 });

      expect(createPanel(kind, [trace], format, null).axisLabels).toEqual(
        labels,
      );
    },
  );

  it("stacks the forecast on what fell, and labels the total", () => {
    const days = [day({ rainMm: 4 }, { rainMm: 6 })];

    const bar = firstBar(createPanel("rain", days, WATER, null).bars);

    expect(bar).toMatchObject({ observedPercent: 40, expectedPercent: 60 });
    expect(bar.label).toBe("10.0");
  });

  it("does not label a dry day", () => {
    const bar = firstBar(createPanel("rain", [day({})], WATER, null).bars);

    expect(bar).toEqual({
      observedPercent: 0,
      expectedPercent: 0,
      label: "",
      equivalentLabel: "",
      isUnknown: false,
      isLargest: false,
    });
  });

  it.each([
    ["the past", day({ rainMm: null })],
    ["the forecast", day(null, { rainMm: null })],
    ["a part of today", day({ rainMm: null }, { rainMm: 5 })],
    ["the hours of a gap", day({ rainMm: 2 }, { rainMm: 5 }, true)],
    ["a day that is only a gap", day(null, null, true)],
  ])(
    "labels an unknown amount in %s with a question mark",
    (_name, unknown) => {
      const bar = firstBar(createPanel("rain", [unknown], WATER, null).bars);

      expect(bar).toMatchObject({ label: "?", isUnknown: true });
    },
  );

  it("marks estimated snow, but not measured snow, rain, or a forecast", () => {
    const estimated = day({ rainMm: 5, snowCm: 5 });
    const measured = day({ snowCm: 5, snowIsMeasured: true });
    const forecast = day(null, { snowCm: 5 });
    const days = [estimated, measured, forecast];

    const snow = createPanel("snow", days, SNOW, null);
    const rain = createPanel("rain", days, WATER, null);

    expect(snow.bars.map(({ label }) => label)).toEqual(["~5.0", "5.0", "5.0"]);
    expect(firstBar(rain.bars).label).toBe("5.0");
    expect(snow.hasEstimates).toBe(true);
    expect(rain.hasEstimates).toBe(false);
  });

  it("labels a gap with an ellipsis while new weather is on its way", () => {
    const days = [day({ rainMm: 2 }, null, true), day({ rainMm: null })];

    const { bars } = createPanel("rain", days, WATER, null, true);

    // The new weather does not tell more about an amount that nobody reported.
    expect(bars.map(({ label }) => label)).toEqual(["…", "?"]);
    expect(bars.every(({ isUnknown }) => isUnknown)).toBe(true);
  });

  it("draws what is known around a gap", () => {
    const today = day({ rainMm: 2 }, { rainMm: 5 }, true);

    const bar = firstBar(createPanel("rain", [today], WATER, null).bars);

    expect(bar.observedPercent).toBeCloseTo(20);
    expect(bar.expectedPercent).toBeCloseTo(50);
  });

  it.each([
    ["an unknown forecast", day({ snowCm: 5 }, { snowCm: null })],
    ["a gap", day({ snowCm: 5 }, { snowCm: 5 }, true)],
  ])(
    "does not explain the mark of an estimate that %s hides",
    (_name, today) => {
      const panel = createPanel("snow", [today], SNOW, null);

      expect(firstBar(panel.bars).label).toBe("?");
      expect(panel.hasEstimates).toBe(false);
    },
  );

  it("finds the largest bar, which keeps its label on a narrow card", () => {
    const days = [
      day({ rainMm: 3 }),
      day({ rainMm: 2 }, { rainMm: 6 }),
      day({ rainMm: 8 }),
      day({}),
    ];

    const { bars } = createPanel("rain", days, WATER, null);

    expect(bars.map(({ isLargest }) => isLargest)).toEqual([
      false,
      true,
      false,
      false,
    ]);
  });

  it("writes below each bar what it would be as the other kind", () => {
    const days = [
      day({ waterMm: 12, rainMm: 2, snowCm: 14 }),
      day(null, { waterMm: 3, rainMm: 3 }),
      day({ waterMm: null, rainMm: null, snowCm: null }),
    ];

    const snow = createPanel("snow", days, SNOW, WATER);
    const rain = createPanel("rain", days, WATER, SNOW);

    expect(snow.equivalentTitle).toBe("below: as rain (mm)");
    expect(rain.equivalentTitle).toBe("below: as snow (cm)");
    expect(snow.bars.map((bar) => bar.equivalentLabel)).toEqual([
      "10.0",
      "",
      "",
    ]);
    expect(rain.bars.map((bar) => bar.equivalentLabel)).toEqual([
      "2.0",
      "3.0",
      "",
    ]);
  });

  it("leaves the other kind out without a format for it", () => {
    const days = [day({ waterMm: 12, rainMm: 2, snowCm: 14 })];

    const panel = createPanel("snow", days, SNOW, null);

    expect(panel.equivalentTitle).toBeNull();
    expect(firstBar(panel.bars).equivalentLabel).toBe("");
  });
});
