/**
 * Tests how the card names the place of its weather.
 */
import { describe, expect, it } from "vitest";

import type { HomeAssistant } from "../src/home-assistant";
import { describePlace } from "../src/place-name";

const ZURICH = { latitude: 47.4582, longitude: 8.5554 };

function createHass(
  numberFormat = "language",
  longitude = -104.66,
): HomeAssistant {
  return {
    config: {
      latitude: 39.85,
      longitude,
      location_name: "Cabin",
      time_zone: "America/Denver",
      unit_system: { accumulated_precipitation: "in" },
    },
    locale: {
      language: "en",
      number_format: numberFormat,
      time_format: "language",
      time_zone: "local",
    },
  };
}

describe("describePlace", () => {
  it("prefers the town, for the home and for another place", () => {
    expect(describePlace("Denver, CO", null, createHass())).toBe("Denver, CO");
    expect(describePlace("Denver, CO", ZURICH, createHass())).toBe(
      "Denver, CO",
    );
  });

  it("names the home as Home Assistant does, without its coordinates", () => {
    expect(describePlace(null, null, createHass())).toBe("Cabin");
  });

  it.each([
    { latitude: 39.85, longitude: -104.66 },
    { latitude: 39.8512, longitude: -104.6581 },
  ])("does not write the coordinates of the home for %j", (location) => {
    expect(describePlace(null, location, createHass())).toBe("Cabin");
  });

  it("writes the coordinates of a place near the home", () => {
    const location = { latitude: 39.86, longitude: -104.66 };

    expect(describePlace(null, location, createHass())).toBe(
      "39.86° N, 104.66° W",
    );
  });

  it.each([
    [ZURICH, "47.46° N, 8.56° E"],
    [{ latitude: -33.95, longitude: 151.18 }, "33.95° S, 151.18° E"],
    [{ latitude: -34.82, longitude: -58.5 }, "34.82° S, 58.50° W"],
    [{ latitude: 0, longitude: 0 }, "0.00° N, 0.00° E"],
  ])("writes the coordinates of another place, %j", (location, expected) => {
    expect(describePlace(null, location, createHass())).toBe(expected);
  });

  it("rounds a place as the services get it, and not as a text", () => {
    // Both have 104.68 as a text, but the services get -104.67 for the home.
    const location = { latitude: 39.85, longitude: -104.68 };
    const hass = createHass("language", -104.675);

    expect(describePlace(null, location, hass)).toBe("39.85° N, 104.68° W");
  });

  it("names the home for a place with the same weather", () => {
    const location = { latitude: 39.85, longitude: -104.675 };
    const hass = createHass("language", -104.67);

    expect(describePlace(null, location, hass)).toBe("Cabin");
  });

  it("names the home when Home Assistant has its exact coordinates", () => {
    const location = { latitude: 39.85, longitude: -104.66 };
    const hass = createHass("language", -104.6618);

    expect(describePlace(null, location, hass)).toBe("Cabin");
  });

  it("writes the place that the services get", () => {
    const location = { latitude: 39.85, longitude: -104.675 };

    expect(describePlace(null, location, createHass())).toBe(
      "39.85° N, 104.67° W",
    );
  });

  it("writes the coordinates in the number format of the profile", () => {
    expect(describePlace(null, ZURICH, createHass("decimal_comma"))).toBe(
      "47,46° N, 8,56° E",
    );
  });
});
