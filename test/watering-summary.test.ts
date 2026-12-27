/**
 * Tests the summary for watering that the card shows below the chart.
 */
import { describe, expect, it } from "vitest";

import type { FrontendLocale } from "../src/home-assistant";
import { AmountFormat, type Units } from "../src/units";
import type { Watering } from "../src/watering";
import { summarizeWatering } from "../src/watering-summary";

const LOCALE: FrontendLocale = { language: "en", number_format: "language" };
const FORMAT = new AmountFormat("water", "metric", LOCALE);
const TARGET_MM = 25;
const SINCE = "Since 10 AM yesterday";

function summarize(
  pastMm: number,
  expectedMm: number,
  unknown: Partial<{ past: number; expected: number; days: number }> = {},
  unreported: Watering["unreported"] = null,
) {
  const { past = 0, expected = 0, days = past + expected } = unknown;
  const watering: Watering = {
    past: { waterMm: pastMm, unknownDays: past },
    unreported,
    expected: { waterMm: expectedMm, unknownDays: expected },
    unknownDays: days,
  };
  const summary = summarizeWatering(watering, TARGET_MM, FORMAT, SINCE);
  return {
    verdict: summary.verdict.replaceAll("\u00a0", " "),
    facts: summary.facts.map(
      ({ name, value }) => `${name}: ${value.replaceAll("\u00a0", " ")}`,
    ),
  };
}

describe("summarizeWatering", () => {
  it("shows the water, the forecast, and the target", () => {
    expect(summarize(10, 5).facts).toEqual([
      "Last 7 days: 10.0 mm",
      "Next 3 days: 5.0 mm",
      "Weekly target: 25.0 mm",
    ]);
  });

  it.each([
    [30, 0, "Enough water: the last 7 days reached the target."],
    [20, 5, "Enough water, if the forecast is right."],
    [10, 5, "10.0 mm short of the target, even with the forecast."],
  ])("compares %f mm and %f mm with the target", (past, expected, verdict) => {
    expect(summarize(past, expected).verdict).toBe(verdict);
  });

  it.each<[Units, number]>([
    ["metric", 24.96],
    ["inches", 24.78],
  ])("agrees with the numbers that it shows in %s", (units, pastMm) => {
    const { verdict, facts } = summarizeWatering(
      {
        past: { waterMm: pastMm, unknownDays: 0 },
        unreported: null,
        expected: { waterMm: 0, unknownDays: 0 },
        unknownDays: 0,
      },
      TARGET_MM,
      new AmountFormat("water", units, LOCALE),
      SINCE,
    );

    expect(facts.at(0)?.value).toBe(facts.at(-1)?.value);
    expect(verdict).toBe("Enough water: the last 7 days reached the target.");
  });

  it("does not reach a tiny target without water", () => {
    const { verdict } = summarizeWatering(
      {
        past: { waterMm: 0, unknownDays: 0 },
        unreported: null,
        expected: { waterMm: 0, unknownDays: 0 },
        unknownDays: 0,
      },
      0.01,
      FORMAT,
      SINCE,
    );

    expect(verdict.replaceAll("\u00a0", " ")).toBe(
      "<0.1 mm short of the target, even with the forecast.",
    );
  });

  it("names the hours without a report, and shows their forecast", () => {
    const unreported = { waterMm: 20, unknownDays: 0 };
    const { verdict, facts } = summarize(2, 3, {}, unreported);

    expect(facts).toEqual([
      "Last 7 days: 2.0 mm",
      "Since 10 AM yesterday: 20.0 mm forecast",
      "Next 3 days: 3.0 mm",
      "Weekly target: 25.0 mm",
    ]);
    expect(verdict).toBe("Enough water, if the forecast is right.");
  });

  it("names the hours without a report also when their forecast is 0", () => {
    const unreported = { waterMm: 0, unknownDays: 0 };
    const { facts } = summarize(2, 3, {}, unreported);

    // Otherwise, the user would wonder where the section is.
    expect(facts.at(1)).toBe("Since 10 AM yesterday: 0 mm forecast");
  });

  it("names the hours without a report also when it knows no forecast", () => {
    const unreported = { waterMm: 0, unknownDays: 1 };
    const { verdict, facts } = summarize(2, 3, { days: 1 }, unreported);

    expect(facts.at(1)).toBe("Since 10 AM yesterday: at least 0 mm forecast");
    expect(verdict).toBe(
      "Cannot compare with the target: the water of 1 day is unknown.",
    );
  });

  it("agrees with the rounded forecast for hours without a report", () => {
    const unreported = { waterMm: 14.96, unknownDays: 0 };
    const { verdict, facts } = summarize(10, 0, {}, unreported);

    expect(facts.at(1)).toBe("Since 10 AM yesterday: 15.0 mm forecast");
    expect(verdict).toBe("Enough water, if the forecast is right.");
  });

  it("says how many days are unknown", () => {
    expect(summarize(10, 5, { past: 1 }).verdict).toBe(
      "Cannot compare with the target: the water of 1 day is unknown.",
    );
    expect(summarize(10, 5, { past: 1, expected: 1 }).verdict).toBe(
      "Cannot compare with the target: the water of 2 days is unknown.",
    );
    // Both parts of today are unknown, but it is only one day.
    expect(summarize(10, 5, { past: 1, expected: 1, days: 1 }).verdict).toBe(
      "Cannot compare with the target: the water of 1 day is unknown.",
    );
  });

  it("marks a sum that leaves out an unknown day", () => {
    expect(summarize(30, 5, { past: 1 }).facts.at(0)).toBe(
      "Last 7 days: at least 30.0 mm",
    );
    expect(summarize(30, 5, { past: 2 }).facts).toEqual([
      "Last 7 days: at least 30.0 mm",
      "Next 3 days: 5.0 mm",
      "Weekly target: 25.0 mm",
    ]);
  });
});
