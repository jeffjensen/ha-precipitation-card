/**
 * Tests the calendar days of a location, also where a day is not 24 hours long.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { addDays, localDate, startOfDay, startOfHour } from "../src/calendar";

const MARQUETTE = "America/Detroit";

function hoursOf(date: string, timeZone: string): number {
  const start = startOfDay(date, timeZone).getTime();
  const end = startOfDay(addDays(date, 1), timeZone).getTime();
  return (end - start) / 3_600_000;
}

describe("startOfHour", () => {
  it("is the last full hour, which can be the moment itself", () => {
    const hour = new Date("2026-12-25T19:00:00Z");

    expect(startOfHour(new Date("2026-12-25T19:59:59.999Z"))).toEqual(hour);
    expect(startOfHour(hour)).toEqual(hour);
  });
});

describe("localDate", () => {
  it("uses the day of the location, not of UTC", () => {
    const evening = new Date("2026-12-25T03:00:00Z");

    expect(localDate(evening, MARQUETTE)).toBe("2026-12-24");
    expect(localDate(evening, "UTC")).toBe("2026-12-25");
    expect(localDate(evening, "Pacific/Auckland")).toBe("2026-12-25");
  });
});

describe("localDate and startOfDay in another browser", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("does not depend on how the browser orders a date", () => {
    // Firefox 110 writes a date in Canada's English as 12/25/2026.
    const dates = Intl.DateTimeFormat.prototype as { readonly format: unknown };
    vi.spyOn(dates, "format", "get").mockReturnValue(() => "12/25/2026");

    const evening = new Date("2026-12-25T03:00:00Z");
    expect(localDate(evening, MARQUETTE)).toBe("2026-12-24");
    // No other test uses this day, because the card remembers the start of one.
    expect(startOfDay("2026-12-19", MARQUETTE).toISOString()).toBe(
      "2026-12-19T05:00:00.000Z",
    );
  });
});

describe("addDays", () => {
  it.each([
    ["2026-12-25", 0, "2026-12-25"],
    ["2026-12-25", 7, "2027-01-01"],
    ["2026-03-01", -1, "2026-02-28"],
    ["2028-02-28", 1, "2028-02-29"],
  ])("adds to %s %i days", (date, count, expected) => {
    expect(addDays(date, count)).toBe(expected);
  });
});

describe("startOfDay", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ["2026-12-25", MARQUETTE, "2026-12-25T05:00:00.000Z"],
    ["2026-07-04", MARQUETTE, "2026-07-04T04:00:00.000Z"],
    ["2026-12-25", "UTC", "2026-12-25T00:00:00.000Z"],
    ["2026-12-25", "Asia/Tehran", "2026-12-24T20:30:00.000Z"],
    ["2026-12-25", "Pacific/Auckland", "2026-12-24T11:00:00.000Z"],
    ["2026-12-25", "Pacific/Midway", "2026-12-25T11:00:00.000Z"],
  ])("finds the first moment of %s in %s", (date, timeZone, expected) => {
    expect(startOfDay(date, timeZone).toISOString()).toBe(expected);
  });

  it("knows the days on which the clock changes", () => {
    expect(hoursOf("2026-03-08", MARQUETTE)).toBe(23);
    expect(hoursOf("2026-11-01", MARQUETTE)).toBe(25);
    expect(hoursOf("2026-12-25", MARQUETTE)).toBe(24);
  });

  it("finds the first moment of a day that has no midnight", () => {
    // Chile moves the clock from 0:00 to 1:00.
    const start = startOfDay("2026-09-06", "America/Santiago");

    expect(start.toISOString()).toBe("2026-09-06T04:00:00.000Z");
  });

  it("searches only once for the first moment of a day", () => {
    const search = vi.spyOn(Intl.DateTimeFormat.prototype, "formatToParts");
    const start = startOfDay("2026-12-20", MARQUETTE);
    expect(search).toHaveBeenCalled();
    search.mockClear();

    expect(startOfDay("2026-12-20", MARQUETTE)).toEqual(start);
    expect(search).not.toHaveBeenCalled();
  });
});
