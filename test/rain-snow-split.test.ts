/**
 * Tests the split of water into rain and snow.
 */
import { describe, expect, it } from "vitest";

import type { HourlyWeather } from "../src/precipitation";
import {
  mostRainMm,
  mostSnowWaterMm,
  snowWaterMm,
  splitWater,
} from "../src/rain-snow-split";

function toCelsius(fahrenheit: number): number {
  return ((fahrenheit - 32) * 5) / 9;
}

function hour(
  waterMm: number | null,
  fahrenheit: number | null,
  kind: HourlyWeather["kind"] = (fahrenheit ?? 0) < 35 ? "snow" : "rain",
): HourlyWeather {
  const temperatureC = fahrenheit === null ? null : toCelsius(fahrenheit);
  return { start: new Date(0), waterMm, temperatureC, kind };
}

describe("snowWaterMm", () => {
  it("knows the usual water in snow", () => {
    expect(snowWaterMm(0)).toBe(0);
    expect(snowWaterMm(2)).toBeCloseTo(2);
  });
});

describe("mostSnowWaterMm", () => {
  it("knows the water in the wettest snow", () => {
    expect(mostSnowWaterMm(0)).toBe(0);
    expect(mostSnowWaterMm(2)).toBeCloseTo(4);
  });
});

describe("splitWater", () => {
  it.each([
    ["40°F is wet snow", 40, 5],
    ["34°F is wet snow", 34, 5],
    ["just below 34°F is average snow", 33.9, 10],
    ["28°F is average snow", 28, 10],
    ["just below 28°F is dry snow", 27.9, 15],
    ["20°F is dry snow", 20, 15],
    ["just below 20°F is powder", 19.9, 20],
    ["-20°F is powder", -20, 20],
  ])("snow at %s", (_name, fahrenheit, ratio) => {
    const { rainMm, snowCm } = splitWater(10, [hour(10, fahrenheit, "snow")]);

    // 10 mm of water is 1 cm, so the depth in cm is the ratio itself.
    expect(snowCm).toBeCloseTo(ratio);
    expect(rainMm).toBe(0);
  });

  it.each([50, 34, 25])("counts rain at %i°F as rain", (fahrenheit) => {
    const { rainMm, snowCm } = splitWater(10, [hour(10, fahrenheit, "rain")]);

    expect(rainMm).toBeCloseTo(10);
    expect(snowCm).toBe(0);
  });

  it("counts only the rain part of a mixed day as rain", () => {
    const hours = [hour(4, 40), hour(6, 30)];

    const { rainMm, snowCm } = splitWater(10, hours);

    expect(rainMm).toBeCloseTo(4);
    expect(snowCm).toBeCloseTo(6);
  });

  it("scales the hours to a daily total that differs from their sum", () => {
    const hours = [hour(1, 40), hour(3, 30)];

    const { rainMm, snowCm } = splitWater(8, hours);

    expect(rainMm).toBeCloseTo(2);
    expect(snowCm).toBeCloseTo(6);
  });

  it("spreads the total evenly when the hours show no water", () => {
    const hours = [hour(0, 40), hour(null, 30), hour(0, 30), hour(0, 30)];

    const { rainMm, snowCm } = splitWater(8, hours);

    expect(rainMm).toBeCloseTo(2);
    expect(snowCm).toBeCloseTo(6);
  });

  it("takes snow without a temperature for usual snow, and still counts rain", () => {
    const hours = [hour(5, null, "rain"), hour(2, null, "snow"), hour(1, 25)];

    const { rainMm, snowCm } = splitWater(8, hours);

    expect(rainMm).toBeCloseTo(5);
    expect(snowCm).toBeCloseTo(2 + 1.5);
  });

  it("ignores the hours that can be rain or snow", () => {
    const hours = [hour(5, 34, null), hour(1, 40), hour(1, 30)];

    const { rainMm, snowCm } = splitWater(8, hours);

    expect(rainMm).toBeCloseTo(4);
    expect(snowCm).toBeCloseTo(4);
  });

  it("does not guess when no hour tells rain from snow", () => {
    const unknown = { rainMm: null, snowCm: null };

    expect(splitWater(8, [hour(8, null, null)])).toEqual(unknown);
    expect(splitWater(8, [hour(8, 34, null)])).toEqual(unknown);
    expect(splitWater(8, [])).toEqual(unknown);
  });

  it("needs no temperature for a dry day", () => {
    expect(splitWater(0, [])).toEqual({ rainMm: 0, snowCm: 0 });
    expect(splitWater(0, [hour(3, 30)])).toEqual({ rainMm: 0, snowCm: 0 });
  });
});

describe("mostRainMm", () => {
  const COLDEST_C = -5;

  it.each([
    ["just below the limit", 22.9, 0],
    ["at the limit", 23, 8],
    ["above the limit", 40, 8],
  ])("knows whether an hour %s can have rain", (_name, fahrenheit, rainMm) => {
    const most = mostRainMm(8, [hour(8, fahrenheit)], COLDEST_C);

    expect(most).toBeCloseTo(rainMm);
  });

  it("counts each hour by its share of the water", () => {
    const hours = [hour(1, 30), hour(3, 10), hour(5, null)];

    expect(mostRainMm(8, hours, COLDEST_C)).toBeCloseTo(2);
  });

  it("counts all hours the same when they show no water", () => {
    const hours = [hour(0, 30), hour(null, 10), hour(0, 10), hour(0, 10)];

    expect(mostRainMm(8, hours, COLDEST_C)).toBeCloseTo(2);
  });

  it("does not guess when no hour has a temperature", () => {
    expect(mostRainMm(8, [hour(8, null)], COLDEST_C)).toBeNull();
    expect(mostRainMm(8, [], COLDEST_C)).toBeNull();
  });
});
