/**
 * Tests the card's options: the defaults, and the messages for wrong values.
 */
import { describe, expect, it } from "vitest";

import { parseConfig } from "../src/config";
import { TEXT } from "../src/constants";

const TYPE = "custom:ha-precipitation-card";

describe("parseConfig", () => {
  it("needs no options", () => {
    expect(parseConfig({ type: TYPE })).toEqual({
      title: "Precipitation",
      showLocation: true,
      location: null,
      daysBack: 10,
      daysAhead: 7,
      showSnow: true,
      showRain: true,
      topChart: "rain",
      showEquivalents: true,
      showTemperatures: true,
      showWatering: true,
      units: "auto",
      weeklyTargetMm: null,
      sources: { forecast: "auto", past: "auto", snow: "auto" },
      coldestRainC: -5,
      intervals: { refreshHours: 1, retryMinutes: 10 },
    });
  });

  it("reads every option", () => {
    const config = parseConfig({
      type: TYPE,
      title: "Snow at the airport",
      show_title: true,
      show_location: false,
      location: { latitude: 46.53, longitude: -87.55 },
      days_back: 3,
      days_ahead: 0,
      show_snow: false,
      show_rain: true,
      top_chart: "snow",
      show_equivalents: false,
      show_temperatures: false,
      show_watering: true,
      units: "metric",
      weekly_target: 30,
      weekly_target_unit: "mm",
      forecast_source: "open_meteo",
      past_source: "open_meteo",
      snow_source: "estimate",
      coldest_rain: -8,
      coldest_rain_unit: "C",
      refresh_hours: 6,
      retry_minutes: 30,
    });

    expect(config).toEqual({
      title: "Snow at the airport",
      showLocation: false,
      location: { latitude: 46.53, longitude: -87.55 },
      daysBack: 3,
      daysAhead: 0,
      showSnow: false,
      showRain: true,
      topChart: "snow",
      showEquivalents: false,
      showTemperatures: false,
      showWatering: true,
      units: "metric",
      weeklyTargetMm: 30,
      sources: { forecast: "open_meteo", past: "open_meteo", snow: "estimate" },
      coldestRainC: -8,
      intervals: { refreshHours: 6, retryMinutes: 30 },
    });
  });

  it.each([
    { show_title: false },
    { show_title: false, title: "Snow at the airport" },
    // The editor hides the title then, so the user could not correct it.
    { show_title: false, title: 5 },
    { title: "" },
    { title: " " },
    // In YAML, this is a title with nothing after it.
    { title: null },
  ])("has no title with %j", (options) => {
    expect(parseConfig({ type: TYPE, ...options }).title).toBeNull();
  });

  it("does not check a target that the card does not show", () => {
    // The editor hides the target then, so the user could not correct it.
    const config = parseConfig({
      type: TYPE,
      show_watering: false,
      weekly_target: 1,
    });

    expect(config.showWatering).toBe(false);
    expect(config.weeklyTargetMm).toBeNull();
  });

  it("stores a target in inches as millimeters", () => {
    const config = parseConfig({
      type: TYPE,
      weekly_target: 2,
      weekly_target_unit: "in",
    });

    expect(config.weeklyTargetMm).toBeCloseTo(50.8);
  });

  it.each([
    ["F", 23, -5],
    ["F", 32, 0],
    ["F", -40, -40],
    ["C", 0, 0],
    ["C", -40, -40],
  ])("reads the coldest rain in %s: %f", (unit, temperature, celsius) => {
    const options = { coldest_rain: temperature, coldest_rain_unit: unit };
    const config = parseConfig({ type: TYPE, ...options });

    expect(config.coldestRainC).toBeCloseTo(celsius);
  });

  it("uses the default when the coldest rain has only a unit", () => {
    // The editor asks for the unit first.
    const config = parseConfig({ type: TYPE, coldest_rain_unit: "F" });

    expect(config.coldestRainC).toBe(-5);
  });

  it.each([[null], [{}], [{ latitude: undefined, longitude: null }]])(
    "uses the home location when the location is %j",
    (location) => {
      // The editor leaves this behind when the user clears both coordinates.
      expect(parseConfig({ type: TYPE, location }).location).toBeNull();
    },
  );

  it("keeps only the coordinates of the location", () => {
    // Home Assistant's map can add a radius.
    const location = { latitude: 46.53, longitude: -87.55, radius: 100 };

    expect(parseConfig({ type: TYPE, location }).location).toEqual({
      latitude: 46.53,
      longitude: -87.55,
    });
  });

  it("accepts the last latitude and longitude", () => {
    const location = { latitude: 90, longitude: -180 };

    expect(parseConfig({ type: TYPE, location }).location).toEqual(location);
  });

  it.each([
    ["home"],
    [{ latitude: 46.53 }],
    [{ latitude: "46.53", longitude: "-87.55" }],
    [{ latitude: 90.1, longitude: 0 }],
    [{ latitude: 0, longitude: -180.1 }],
    [{ latitude: Number.NaN, longitude: 0 }],
  ])("explains what is wrong with the location %j", (location) => {
    expect(() => parseConfig({ type: TYPE, location })).toThrow(
      "location must have a latitude from -90 to 90 and a longitude from " +
        "-180 to 180.",
    );
  });

  it.each([
    ["show_snow", { showSnow: true, showRain: false, showWatering: false }],
    ["show_rain", { showSnow: false, showRain: true, showWatering: false }],
    ["show_watering", { showSnow: false, showRain: false, showWatering: true }],
  ])("accepts a card that shows only what %s turns on", (option, expected) => {
    const allOff = { show_snow: false, show_rain: false, show_watering: false };

    const options = parseConfig({ type: TYPE, ...allOff, [option]: true });

    expect(options).toMatchObject(expected);
  });

  it.each([
    ["days_back", { days_back: 31 }],
    ["days_ahead", { days_ahead: 15 }],
    ["coldest_rain", { coldest_rain: 20, coldest_rain_unit: "C" }],
  ])("ignores a wrong %s only without a chart", (option, wrong) => {
    const read = (shown: object) =>
      parseConfig({ type: TYPE, ...wrong, ...shown });
    const onlySummary = { show_snow: false, show_rain: false };

    expect(() => read({ show_snow: false })).toThrow(option);
    expect(() => read({ show_rain: false })).toThrow(option);
    expect(read(onlySummary)).toEqual(
      parseConfig({ type: TYPE, ...onlySummary }),
    );
  });

  it("ignores the options that Home Assistant adds to every card", () => {
    const config = parseConfig({ type: TYPE, grid_options: { columns: 6 } });

    expect(config).toEqual(parseConfig({ type: TYPE }));
  });

  it.each([undefined, null, "text", 5, []])("rejects %j", (config) => {
    expect(() => parseConfig(config)).toThrow(TEXT.invalidConfig);
  });

  it.each([
    [{ days_back: -1 }, "days_back must be a whole number from 0 to 30."],
    [{ days_back: 31 }, "days_back must be a whole number from 0 to 30."],
    [{ days_back: "10" }, "days_back must be a whole number from 0 to 30."],
    [{ days_ahead: 1.5 }, "days_ahead must be a whole number from 0 to 14."],
    [{ days_ahead: 15 }, "days_ahead must be a whole number from 0 to 14."],
    [
      { refresh_hours: 0 },
      "refresh_hours must be a whole number from 1 to 24.",
    ],
    [
      { refresh_hours: 0.5 },
      "refresh_hours must be a whole number from 1 to 24.",
    ],
    [
      { refresh_hours: 25 },
      "refresh_hours must be a whole number from 1 to 24.",
    ],
    [
      { retry_minutes: 4 },
      "retry_minutes must be a whole number from 5 to 60.",
    ],
    [
      { retry_minutes: "10" },
      "retry_minutes must be a whole number from 5 to 60.",
    ],
    [{ show_snow: "yes" }, "show_snow must be true or false."],
    [{ show_rain: 1 }, "show_rain must be true or false."],
    [{ show_equivalents: 0 }, "show_equivalents must be true or false."],
    [{ show_temperatures: "H" }, "show_temperatures must be true or false."],
    [{ show_watering: "no" }, "show_watering must be true or false."],
    [
      { show_snow: false, show_rain: false, show_watering: false },
      "Turn on rain, snow, or the summary for watering: set show_rain, " +
        "show_snow, or show_watering to true.",
    ],
    [{ units: "feet" }, "units must be one of: auto, inches, metric."],
    [
      { forecast_source: "acis" },
      "forecast_source must be one of: auto, open_meteo.",
    ],
    [{ past_source: true }, "past_source must be one of: auto, open_meteo."],
    [
      { snow_source: "open_meteo" },
      "snow_source must be one of: auto, estimate.",
    ],
    [
      { weekly_target: -1, weekly_target_unit: "in" },
      "weekly_target must be a number above 0.",
    ],
    [
      { weekly_target: 0, weekly_target_unit: "in" },
      "weekly_target must be a number above 0.",
    ],
    [
      { weekly_target: Number.NaN, weekly_target_unit: "in" },
      "weekly_target must be a number above 0.",
    ],
    [
      { weekly_target: Number.POSITIVE_INFINITY, weekly_target_unit: "in" },
      "weekly_target must be a number above 0.",
    ],
    [
      { weekly_target: 1, weekly_target_unit: "cm" },
      "weekly_target_unit must be one of: in, mm.",
    ],
    [{ title: 5 }, "title must be a text."],
    [{ top_chart: "both" }, "top_chart must be one of: rain, snow."],
    [{ show_title: "no" }, "show_title must be true or false."],
    [{ weekly_target: 1 }, "weekly_target needs weekly_target_unit: in or mm."],
    [{ coldest_rain: 23 }, "coldest_rain needs coldest_rain_unit: F or C."],
    [
      { coldest_rain: 23, coldest_rain_unit: "K" },
      "coldest_rain_unit must be one of: F, C.",
    ],
    [
      { coldest_rain: 32.1, coldest_rain_unit: "F" },
      "coldest_rain must be a number from -40 to 32 in F.",
    ],
    [
      { coldest_rain: 23, coldest_rain_unit: "C" },
      "coldest_rain must be a number from -40 to 0 in C.",
    ],
    [
      { coldest_rain: -41, coldest_rain_unit: "C" },
      "coldest_rain must be a number from -40 to 0 in C.",
    ],
    [
      { coldest_rain: "23", coldest_rain_unit: "F" },
      "coldest_rain must be a number from -40 to 32 in F.",
    ],
    [
      { coldest_rain: Number.NaN, coldest_rain_unit: "F" },
      "coldest_rain must be a number from -40 to 32 in F.",
    ],
  ])("explains what is wrong with %j", (options, message) => {
    expect(() => parseConfig({ type: TYPE, ...options })).toThrow(message);
  });
});
