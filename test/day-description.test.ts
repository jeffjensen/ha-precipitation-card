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

function createDescriber(
  showsEquivalents: boolean,
  isLoading: boolean,
): DayDescriber {
  return new DayDescriber(
    TODAY,
    LOCALE,
    new AmountFormat("snow", "metric", LOCALE),
    new AmountFormat("water", "metric", LOCALE),
    showsEquivalents,
    { observedUntil: "2 PM", forecastFrom: "5 PM" },
    isLoading,
  );
}

const DRY: Amounts = {
  waterMm: 0,
  knownWaterMm: 0,
  rainMm: 0,
  snowCm: 0,
  snowIsMeasured: false,
};

function describeDay(
  day: Partial<DayPrecipitation>,
  showsEquivalents = true,
  isLoading = false,
) {
  const text = createDescriber(showsEquivalents, isLoading).describe({
    date: "2026-12-18",
    observed: null,
    expected: null,
    hasGap: false,
    ...day,
  });
  // The no-break space before a unit is hard to see in a test.
  return {
    title: text.title,
    snow: text.snow.replaceAll("\u00a0", " "),
    rain: text.rain.replaceAll("\u00a0", " "),
    snowAsRain: text.equivalents.snow?.replaceAll("\u00a0", " "),
    rainAsSnow: text.equivalents.rain?.replaceAll("\u00a0", " "),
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

  it("tells until when the amount of today fell, and what comes after", () => {
    const day = {
      date: TODAY,
      observed: { ...DRY, snowCm: 1 },
      expected: { ...DRY, snowCm: 2, rainMm: 3 },
    };

    expect(describeDay(day)).toMatchObject({
      snow: "1.0 cm (estimated) until 2 PM, 2.0 cm forecast",
      rain: "0 mm until 2 PM, 3.0 mm forecast",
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
      snow: "unknown until 2 PM, 0 cm forecast",
      rain: "unknown until 2 PM, 3.0 mm forecast",
    });
    expect(describeDay({ expected: unknown }).rain).toBe("unknown forecast");
  });

  it("says that the amount of a gap is unknown", () => {
    const observed = { ...DRY, snowCm: 1, rainMm: 2 };
    const expected = { ...DRY, rainMm: 3 };

    expect(describeDay({ observed, expected, hasGap: true })).toMatchObject({
      snow: "1.0 cm (estimated) until 2 PM, unknown until 5 PM, 0 cm forecast",
      rain: "2.0 mm until 2 PM, unknown until 5 PM, 3.0 mm forecast",
    });
    expect(describeDay({ observed, hasGap: true }).rain).toBe(
      "2.0 mm until 2 PM, then unknown",
    );
    expect(describeDay({ expected, hasGap: true }).rain).toBe(
      "unknown until 5 PM, 3.0 mm forecast",
    );
    expect(describeDay({ hasGap: true }).rain).toBe("unknown");
  });

  it("says that it loads the amount of a gap", () => {
    const observed = { ...DRY, rainMm: 2 };
    const expected = { ...DRY, rainMm: 3 };
    const describeRain = (day: Partial<DayPrecipitation>) =>
      describeDay(day, true, true).rain;

    expect(describeRain({ observed, expected, hasGap: true })).toBe(
      "2.0 mm until 2 PM, loading…, 3.0 mm forecast",
    );
    expect(describeRain({ observed, hasGap: true })).toBe(
      "2.0 mm until 2 PM, loading…",
    );
    expect(describeRain({ expected, hasGap: true })).toBe(
      "loading…, 3.0 mm forecast",
    );
    expect(describeRain({ hasGap: true })).toBe("loading…");
    expect(describeRain({ observed: { ...DRY, rainMm: null } })).toBe(
      "unknown",
    );
  });

  it("tells what the whole day would be as the other kind", () => {
    const day = {
      observed: { ...DRY, waterMm: 3, rainMm: 1, snowCm: 3 },
      expected: { ...DRY, waterMm: 4, snowCm: 5 },
    };

    expect(describeDay(day)).toMatchObject({
      snowAsRain: "As rain: 6.0 mm",
      rainAsSnow: "As snow: 1.0 cm",
    });
  });

  it("does not turn nothing, or an unknown amount, into the other kind", () => {
    const unknown = { ...DRY, rainMm: null, snowCm: null };

    for (const observed of [DRY, unknown]) {
      const text = describeDay({ observed });
      expect(text.snowAsRain).toBeUndefined();
      expect(text.rainAsSnow).toBeUndefined();
    }
  });

  it("can leave out the other kind", () => {
    const observed = { ...DRY, waterMm: 3, rainMm: 1, snowCm: 3 };

    const text = describeDay({ observed }, false);

    expect(text.snowAsRain).toBeUndefined();
    expect(text.rainAsSnow).toBeUndefined();
  });
});
