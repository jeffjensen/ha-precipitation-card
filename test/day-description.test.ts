/**
 * Tests the texts of one day, which the card shows below the chart and gives
 * to screen readers.
 */
import { describe, expect, it } from "vitest";

import { DayDescriber } from "../src/day-description";
import type { FrontendLocale } from "../src/home-assistant";
import type { Amounts, DayPrecipitation } from "../src/precipitation";
import { AmountFormat } from "../src/units";

const LOCALE: FrontendLocale = { language: "en", number_format: "language" };
const TODAY = "2026-12-25";

const describer = new DayDescriber(
  TODAY,
  LOCALE,
  new AmountFormat("snow", "metric", LOCALE),
  new AmountFormat("water", "metric", LOCALE),
);

const DRY: Amounts = {
  waterMm: 0,
  knownWaterMm: 0,
  rainMm: 0,
  snowCm: 0,
  snowIsMeasured: false,
};

function describeDay(day: Partial<DayPrecipitation>) {
  const text = describer.describe({
    date: "2026-12-18",
    observed: null,
    expected: null,
    ...day,
  });
  // The no-break space before a unit is hard to see in a test.
  return {
    title: text.title,
    snow: text.snow.replaceAll("\u00a0", " "),
    rain: text.rain.replaceAll("\u00a0", " "),
  };
}

describe("DayDescriber", () => {
  it("names the day, whatever the time zone of the browser is", () => {
    expect(describeDay({}).title).toBe("Fri, Dec 18");
    expect(describeDay({ date: TODAY }).title).toBe("Today, Fri, Dec 25");
  });

  it("tells whether the snow of a past day is measured", () => {
    const amounts = { ...DRY, rainMm: 2.5, snowCm: 5 };

    const estimated = describeDay({ observed: amounts });
    const measured = describeDay({
      observed: { ...amounts, snowIsMeasured: true },
    });

    expect(estimated).toMatchObject({
      snow: "5.0 cm (estimated)",
      rain: "2.5 mm",
    });
    expect(measured.snow).toBe("5.0 cm (measured)");
  });

  it("does not call a day without snow an estimate", () => {
    expect(describeDay({ observed: DRY })).toMatchObject({
      snow: "0 cm",
      rain: "0 mm",
    });
  });

  it("marks the amounts of a coming day as forecast", () => {
    const day = { expected: { ...DRY, snowCm: 5 } };

    expect(describeDay(day)).toMatchObject({
      snow: "5.0 cm forecast",
      rain: "0 mm forecast",
    });
  });

  it("separates what fell today from the forecast", () => {
    const day = {
      date: TODAY,
      observed: { ...DRY, snowCm: 1 },
      expected: { ...DRY, snowCm: 2, rainMm: 3 },
    };

    expect(describeDay(day)).toMatchObject({
      snow: "1.0 cm so far (estimated), 2.0 cm forecast",
      rain: "0 mm so far, 3.0 mm forecast",
    });
  });

  it("says when an amount is unknown", () => {
    const unknown = { ...DRY, rainMm: null, snowCm: null };

    expect(describeDay({ observed: unknown })).toMatchObject({
      snow: "unknown",
      rain: "unknown",
    });
    expect(
      describeDay({ observed: unknown, expected: { ...DRY, rainMm: 3 } }),
    ).toMatchObject({
      snow: "unknown so far, 0 cm forecast",
      rain: "unknown so far, 3.0 mm forecast",
    });
    expect(describeDay({ expected: unknown }).rain).toBe("unknown forecast");
  });
});
