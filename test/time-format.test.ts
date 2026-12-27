/**
 * Tests that the card writes a time as the rest of Home Assistant does.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import type { HomeAssistant, ProfileLocale } from "../src/home-assistant";
import { createTimeFormat } from "../src/time-format";

/** 14:00 in Detroit, and 12:00 in Denver. */
const TIME = new Date("2026-12-25T19:00:00Z");

function write(profile: Partial<ProfileLocale>, time = TIME): string {
  const locale: ProfileLocale = {
    language: "en",
    number_format: "language",
    time_format: "language",
    time_zone: "local",
    ...profile,
  };
  const config: HomeAssistant["config"] = {
    latitude: 39.85,
    longitude: -104.66,
    location_name: "Home",
    time_zone: "America/Denver",
    unit_system: { accumulated_precipitation: "in" },
  };
  vi.stubEnv("TZ", "America/Detroit");
  // Some browsers write a narrow space before "PM".
  return createTimeFormat({ config, locale })
    .format(time)
    .replaceAll(/\s/g, " ");
}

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
