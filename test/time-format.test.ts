/**
 * Tests that the card writes a time as the rest of Home Assistant does.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { HomeAssistant, ProfileLocale } from "../src/home-assistant";
import { createTimeFormat, writeHour } from "../src/time-format";

/** 14:00 in Detroit, and 12:00 in Denver. */
const TIME = new Date("2026-12-25T19:00:00Z");

const PROFILE: ProfileLocale = {
  language: "en",
  number_format: "language",
  time_format: "language",
  time_zone: "local",
};

/** Some browsers write a narrow space before "PM". */
function withPlainSpaces(text: string): string {
  return text.replaceAll(/\s/g, " ");
}

function createHass(profile: Partial<ProfileLocale>): HomeAssistant {
  return {
    config: {
      latitude: 39.85,
      longitude: -104.66,
      location_name: "Home",
      time_zone: "America/Denver",
      unit_system: { accumulated_precipitation: "in" },
    },
    locale: { ...PROFILE, ...profile },
  };
}

function write(profile: Partial<ProfileLocale>, time = TIME): string {
  return withPlainSpaces(createTimeFormat(createHass(profile)).format(time));
}

beforeEach(() => {
  vi.stubEnv("TZ", "America/Detroit");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("createTimeFormat", () => {
  it.each([
    [{ time_format: "language" }, "Dec 25, 2026, 2:00 PM"],
    [{ time_format: "language", language: "de" }, "25.12.2026, 14:00"],
    [{ time_format: "24" }, "Dec 25, 2026, 14:00"],
    [{ time_format: "12", language: "de" }, "25.12.2026, 02:00 PM"],
  ])("follows the time format of the profile %j", (profile, expected) => {
    expect(write(profile)).toBe(expected);
  });

  it("uses the time zone of the server when the profile says so", () => {
    expect(write({ time_zone: "server" })).toBe("Dec 25, 2026, 12:00 PM");
    expect(write({ time_zone: "server", time_format: "24" })).toBe(
      "Dec 25, 2026, 12:00",
    );
  });

  it("can follow the time format of the browser", () => {
    const { hour12 } = new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
    }).resolvedOptions();
    const expected = hour12 ? "25.12.2026, 02:00 PM" : "25.12.2026, 14:00";

    expect(write({ time_format: "system", language: "de" })).toBe(expected);
  });

  it("writes midnight as 00:00, not as 24:00", () => {
    const midnight = new Date("2026-12-25T05:00:00Z");

    expect(write({ time_format: "24" }, midnight)).toBe("Dec 25, 2026, 00:00");
  });
});

it("uses the time zone of a browser that does not know that of the server", () => {
  const hass = createHass({ time_zone: "server" });
  const config = { ...hass.config, time_zone: "America/New_Town" };
  const unknown = { ...hass, config };

  expect(withPlainSpaces(createTimeFormat(unknown).format(TIME))).toBe(
    "Dec 25, 2026, 2:00 PM",
  );
  expect(withPlainSpaces(writeHour(TIME, "America/Detroit", unknown))).toBe(
    "2 PM",
  );
});

describe("writeHour", () => {
  function writeIn(
    timeZone: string,
    profile: Partial<ProfileLocale> = {},
  ): string {
    return withPlainSpaces(writeHour(TIME, timeZone, createHass(profile)));
  }

  it("follows the choice of 12 or 24 hours", () => {
    expect(writeIn("America/Detroit", { time_format: "12" })).toBe("2 PM");
    expect(writeIn("America/Detroit", { time_format: "24" })).toBe("14:00");
  });

  it("names the time zone of a location with another time", () => {
    expect(writeIn("America/Chicago")).toBe("1 PM CST");
    expect(writeIn("America/Chicago", { time_format: "24" })).toBe("13:00 CST");
    // Another time zone with the same time.
    expect(writeIn("America/New_York")).toBe("2 PM");
  });

  it("compares the time with that of the server when the profile says so", () => {
    const profile = { time_zone: "server" };

    expect(writeIn("America/Denver", profile)).toBe("12 PM");
    expect(writeIn("America/Detroit", profile)).toBe("2 PM EST");
  });

  it("writes the minutes where the hours begin at another time", () => {
    vi.stubEnv("TZ", "Asia/Kolkata");

    expect(writeIn("Asia/Kolkata")).toBe("12:30 AM");
  });
});
