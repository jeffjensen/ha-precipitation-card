/**
 * Tests the water of the past week and the coming days, and how it compares
 * with the weekly target.
 */
import { describe, expect, it } from "vitest";

import { addDays } from "../src/calendar";
import type { Amounts, DayPrecipitation } from "../src/precipitation";
import { compareWithTarget, sumWater, type Watering } from "../src/watering";

const TODAY = "2026-12-25";

function amounts(waterMm: number | null, knownWaterMm = waterMm ?? 0): Amounts {
  return {
    waterMm,
    knownWaterMm,
    rainMm: null,
    snowCm: 99,
    snowIsMeasured: false,
  };
}

function past(offset: number, waterMm: number | null): DayPrecipitation {
  const date = addDays(TODAY, offset);
  return { date, observed: amounts(waterMm), expected: null, hasGap: false };
}

function ahead(offset: number, waterMm: number | null): DayPrecipitation {
  const date = addDays(TODAY, offset);
  return { date, observed: null, expected: amounts(waterMm), hasGap: false };
}

function today(
  observedMm: number | null,
  expectedMm: number | null,
): DayPrecipitation {
  return {
    date: TODAY,
    observed: amounts(observedMm),
    expected: amounts(expectedMm),
    hasGap: false,
  };
}

describe("sumWater", () => {
  it("adds up today so far and the six days before it", () => {
    const days = [past(-7, 100), past(-6, 1), past(-1, 2), today(4, 0)];

    expect(sumWater(days, TODAY).past).toEqual({ waterMm: 7, unknownDays: 0 });
  });

  it("adds up the rest of today and the three days after it", () => {
    const days = [today(0, 1), ahead(1, 2), ahead(3, 4), ahead(4, 100)];

    expect(sumWater(days, TODAY).expected).toEqual({
      waterMm: 7,
      unknownDays: 0,
    });
  });

  it("counts the days whose water is unknown", () => {
    const days = [past(-2, null), past(-1, 3), today(null, null), ahead(1, 5)];

    expect(sumWater(days, TODAY)).toEqual({
      past: { waterMm: 3, unknownDays: 2 },
      unreported: null,
      expected: { waterMm: 5, unknownDays: 1 },
      unknownDays: 2,
    });
  });

  it("reaches the target with the known hours of an unknown day", () => {
    const day = { ...past(-1, null), observed: amounts(null, 46) };
    const water = sumWater([day], TODAY);

    expect(water.past).toEqual({ waterMm: 46, unknownDays: 1 });
    expect(compareWithTarget(water, 25)).toEqual({ result: "reached" });
  });

  it("counts a day with a gap as unknown, and keeps the water around it", () => {
    // The card could not load new weather since the day before yesterday.
    const days: DayPrecipitation[] = [
      { ...past(-2, 2), hasGap: true },
      { ...past(-1, 0), observed: null, hasGap: true },
      { ...ahead(0, 3), hasGap: true },
      ahead(1, 5),
    ];

    expect(sumWater(days, TODAY)).toEqual({
      past: { waterMm: 2, unknownDays: 3 },
      unreported: null,
      expected: { waterMm: 8, unknownDays: 0 },
      unknownDays: 3,
    });
  });

  it("keeps the hours of yesterday without a report apart", () => {
    // Their observations arrive with the next answer.
    const days = [{ ...today(2, 5), date: addDays(TODAY, -1) }, today(0, 3)];

    expect(sumWater(days, TODAY)).toEqual({
      past: { waterMm: 2, unknownDays: 0 },
      unreported: { waterMm: 5, unknownDays: 0 },
      expected: { waterMm: 3, unknownDays: 0 },
      unknownDays: 0,
    });
  });

  it("counts yesterday as unknown when its forecast is unknown too", () => {
    const days = [{ ...today(2, null), date: addDays(TODAY, -1) }, today(0, 3)];

    expect(sumWater(days, TODAY)).toEqual({
      past: { waterMm: 2, unknownDays: 0 },
      unreported: { waterMm: 0, unknownDays: 1 },
      expected: { waterMm: 3, unknownDays: 0 },
      unknownDays: 1,
    });
  });

  it("counts today once when both of its parts are unknown", () => {
    expect(sumWater([today(null, null)], TODAY).unknownDays).toBe(1);
    expect(sumWater([today(null, 1)], TODAY).unknownDays).toBe(1);
    expect(sumWater([today(1, null)], TODAY).unknownDays).toBe(1);
  });
});

describe("compareWithTarget", () => {
  const TARGET_MM = 25;

  function watering(
    pastMm: number,
    expectedMm: number,
    unknownPast = 0,
    unknownExpected = 0,
  ): Watering {
    return {
      past: { waterMm: pastMm, unknownDays: unknownPast },
      unreported: null,
      expected: { waterMm: expectedMm, unknownDays: unknownExpected },
      unknownDays: unknownPast + unknownExpected,
    };
  }

  it("counts the forecast for hours without a report", () => {
    const unreported = { waterMm: 5, unknownDays: 0 };

    expect(
      compareWithTarget({ ...watering(10, 10), unreported }, TARGET_MM),
    ).toEqual({ result: "reachedByForecast" });
    expect(
      compareWithTarget({ ...watering(10, 5), unreported }, TARGET_MM),
    ).toEqual({ result: "short", missingMm: 5 });
  });

  it("needs only the past days when they reach the target", () => {
    const enough = { result: "reached" };

    expect(compareWithTarget(watering(25, 0), TARGET_MM)).toEqual(enough);
    expect(compareWithTarget(watering(30, 9), TARGET_MM)).toEqual(enough);
  });

  it("reaches the target when only the arithmetic is short", () => {
    const almost = 25 - 1e-9;

    expect(compareWithTarget(watering(almost, 0), TARGET_MM)).toEqual({
      result: "reached",
    });
    expect(compareWithTarget(watering(20, almost - 20), TARGET_MM)).toEqual({
      result: "reachedByForecast",
    });
  });

  it("tells when only the forecast reaches the target", () => {
    expect(compareWithTarget(watering(20, 5), TARGET_MM)).toEqual({
      result: "reachedByForecast",
    });
  });

  it("tells how much is missing", () => {
    expect(compareWithTarget(watering(10, 5), TARGET_MM)).toEqual({
      result: "short",
      missingMm: 10,
    });
  });

  it.each([
    ["past", watering(10, 5, 1, 0)],
    ["coming", watering(10, 5, 0, 1)],
  ])("does not call it short when a %s day is unknown", (_name, water) => {
    expect(compareWithTarget(water, TARGET_MM)).toEqual({ result: "unknown" });
  });

  it("still reaches the target when an unknown day could only add water", () => {
    expect(compareWithTarget(watering(25, 0, 1, 1), TARGET_MM)).toEqual({
      result: "reached",
    });
    expect(compareWithTarget(watering(20, 5, 1, 1), TARGET_MM)).toEqual({
      result: "reachedByForecast",
    });
  });
});
