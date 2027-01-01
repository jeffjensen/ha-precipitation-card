/**
 * Tests the display units: which ones Home Assistant asks for, and how the card
 * converts and writes an amount or a temperature.
 */
import { describe, expect, it } from "vitest";

import type { FrontendLocale } from "../src/home-assistant";
import {
  AmountFormat,
  TemperatureFormat,
  type Units,
  resolveUnits,
} from "../src/units";

const ENGLISH: FrontendLocale = { language: "en", number_format: "language" };

const MM_PER_INCH = 25.4;
const CM_PER_INCH = 2.54;

/** Puts the no-break space before the unit, which a test cannot show. */
function withUnit(amount: string, unit: string): string {
  return `${amount}\u00a0${unit}`;
}

describe("resolveUnits", () => {
  it.each([
    ["auto", "in", "inches"],
    ["auto", "mm", "metric"],
    ["inches", "mm", "inches"],
    ["metric", "in", "metric"],
  ] as const)(
    "turns the setting %s and Home Assistant's %s into %s",
    (setting, homeAssistantUnit, expected) => {
      expect(resolveUnits(setting, homeAssistantUnit)).toBe(expected);
    },
  );
});

describe("AmountFormat", () => {
  it.each<[Units, "water" | "snow", number, string, string]>([
    ["inches", "water", 0.35 * MM_PER_INCH, "0.35", "in"],
    ["inches", "snow", 5 * CM_PER_INCH, "5.0", "in"],
    ["metric", "water", 8.9, "8.9", "mm"],
    ["metric", "snow", 12.7, "12.7", "cm"],
  ])("writes %s of %s", (units, quantity, stored, number, unit) => {
    const format = new AmountFormat(quantity, units, ENGLISH);

    expect(format.unit).toBe(unit);
    expect(format.number(stored)).toBe(number);
    expect(format.withUnit(stored)).toBe(withUnit(number, unit));
  });

  it("converts a stored amount to the display unit", () => {
    const water = new AmountFormat("water", "inches", ENGLISH);
    const snow = new AmountFormat("snow", "inches", ENGLISH);

    expect(water.toDisplay(50.8)).toBeCloseTo(2);
    expect(snow.toDisplay(5.08)).toBeCloseTo(2);
  });

  it("writes no precipitation as a plain 0", () => {
    const format = new AmountFormat("water", "inches", ENGLISH);

    expect(format.number(0)).toBe("0");
  });

  it.each<[Units, "water" | "snow", string]>([
    ["inches", "water", "<0.01"],
    ["inches", "snow", "<0.1"],
    ["metric", "water", "<0.1"],
    ["metric", "snow", "<0.1"],
  ])(
    "does not write a tiny amount as 0 for %s of %s",
    (units, quantity, expected) => {
      const format = new AmountFormat(quantity, units, ENGLISH);

      expect(format.number(0.001)).toBe(expected);
    },
  );

  it("writes an amount from half of the smallest step on as that step", () => {
    const format = new AmountFormat("water", "inches", ENGLISH);

    expect(format.number(0.007 * MM_PER_INCH)).toBe("0.01");
    expect(format.number(0.004 * MM_PER_INCH)).toBe("<0.01");
  });

  it.each<[Units, "water" | "snow", number, number]>([
    ["inches", "water", 0.996 * MM_PER_INCH, 1 * MM_PER_INCH],
    ["inches", "snow", 0.96 * CM_PER_INCH, 1 * CM_PER_INCH],
    // The binary values of these halves are a tiny bit too low, so ordinary
    // arithmetic can round them down.
    ["inches", "water", 1.275 * MM_PER_INCH, 1.28 * MM_PER_INCH],
    ["metric", "water", 24.95, 25],
    ["metric", "snow", 0.15, 0.2],
    ["metric", "water", 1234.56, 1234.6],
    ["metric", "snow", 4.94, 4.9],
  ])(
    "rounds %s of %s to the number that it writes",
    (units, quantity, stored, rounded) => {
      const format = new AmountFormat(quantity, units, ENGLISH);

      expect(format.round(stored)).toBeCloseTo(rounded, 9);
      expect(format.number(stored)).toBe(format.number(rounded));
    },
  );

  it("writes an axis value with no more decimals than it needs", () => {
    const format = new AmountFormat("water", "inches", ENGLISH);

    expect(format.axisValue(1)).toBe("1");
    expect(format.axisValue(0.5)).toBe("0.5");
    expect(format.axisValue(0.25)).toBe("0.25");
    expect(format.axisValue(0.005)).toBe("0.005");
  });

  it.each([
    ["language", "de", "2,5"],
    ["comma_decimal", "de", "2.5"],
    ["decimal_comma", "en", "2,5"],
    ["space_comma", "en", "2,5"],
    ["quote_decimal", "de", "2.5"],
    ["none", "de", "2.5"],
  ])(
    "follows the number format %s of a user who reads %s",
    (number_format, language, expected) => {
      const locale = { language, number_format };
      const format = new AmountFormat("water", "metric", locale);

      expect(format.number(2.5)).toBe(expected);
    },
  );

  it("follows the browser when the user chose the system's number format", () => {
    const locale = { language: "de", number_format: "system" };
    const format = new AmountFormat("water", "metric", locale);

    const expected = new Intl.NumberFormat(undefined, {
      minimumFractionDigits: 1,
    }).format(2.5);
    expect(format.number(2.5)).toBe(expected);
  });
});

describe("TemperatureFormat", () => {
  it.each<[Units, number, string, string]>([
    ["inches", 0, "32", "32°F"],
    ["inches", 40, "104", "104°F"],
    ["inches", -25, "-13", "-13°F"],
    ["metric", 21.4, "21", "21°C"],
    ["metric", -12.6, "-13", "-13°C"],
  ])("writes for %s %f°C as %s", (units, celsius, number, withDegrees) => {
    const format = new TemperatureFormat(units, ENGLISH);

    expect(format.number(celsius)).toBe(number);
    expect(format.withUnit(celsius)).toBe(withDegrees);
  });

  it.each<[Units, number, string]>([
    ["metric", -0.4, "0"],
    ["metric", -0.5, "-1"],
    ["metric", 0.4, "0"],
    // -0.4°F
    ["inches", -18, "0"],
  ])("writes for %s %f°C as %s, and never as -0", (units, celsius, number) => {
    expect(new TemperatureFormat(units, ENGLISH).number(celsius)).toBe(number);
  });

  it("writes the digits of the user's language", () => {
    const locale = { language: "fa", number_format: "language" };

    expect(new TemperatureFormat("metric", locale).number(25)).toBe("۲۵");
  });
});
