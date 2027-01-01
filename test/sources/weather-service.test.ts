/**
 * Tests how the card reads the forecast of the National Weather Service.
 */
import { describe, expect, it } from "vitest";

import { loadOfficialForecast } from "../../src/sources/weather-service";
import {
  BUFFALO,
  answerRequests,
  json,
  requestedUrls,
  useAnswers,
} from "./answers";

const GRID_URL = "https://api.weather.gov/gridpoints/BUF/40,50";

const WATER = {
  uom: "wmoUnit:mm",
  values: [
    { validTime: "2026-12-26T08:00:00+00:00/PT2H", value: 3 },
    { validTime: "2026-12-26T10:00:00+00:00/PT1H", value: null },
  ],
};

const TEMPERATURE = {
  uom: "wmoUnit:degC",
  values: [{ validTime: "2026-12-26T08:00:00+00:00/PT2H", value: 3 }],
};

const GRID = {
  quantitativePrecipitation: WATER,
  temperature: TEMPERATURE,
};

function answerWith(
  grid: Readonly<Record<string, unknown>>,
  point: Readonly<Record<string, unknown>> = {},
) {
  return answerRequests(({ href }) =>
    href === GRID_URL
      ? json({ properties: grid })
      : json({ properties: { forecastGridData: GRID_URL, ...point } }),
  );
}

useAnswers();

describe("loadOfficialForecast", () => {
  it("asks where the forecast of the place is, and then for it", async () => {
    const fetchMock = answerWith(GRID);

    await loadOfficialForecast(BUFFALO);

    expect(requestedUrls(fetchMock).map(({ href }) => href)).toEqual([
      "https://api.weather.gov/points/42.94,-78.73",
      GRID_URL,
    ]);
  });

  it("asks for a newer forecast each time, but not where it is", async () => {
    const fetchMock = answerWith(GRID);

    await loadOfficialForecast(BUFFALO);

    const cacheModes = fetchMock.mock.calls.map(([, { cache }]) => cache);
    expect(cacheModes).toEqual(["default", "no-cache"]);
  });

  it("divides the water between its hours, but not the temperature", async () => {
    answerWith(GRID);

    const { hours } = await loadOfficialForecast(BUFFALO);

    expect(hours).toEqual([
      {
        start: new Date("2026-12-26T08:00:00Z"),
        waterMm: 1.5,
        temperatureC: 3,
        kind: null,
      },
      {
        start: new Date("2026-12-26T09:00:00Z"),
        waterMm: 1.5,
        temperatureC: 3,
        kind: null,
      },
      {
        start: new Date("2026-12-26T10:00:00Z"),
        waterMm: null,
        temperatureC: null,
        kind: null,
      },
    ]);
  });

  it("has the hours that have only a temperature", async () => {
    const validTime = "2026-12-26T10:00:00+00:00/PT2H";
    const values = [...TEMPERATURE.values, { validTime, value: -4 }];
    answerWith({ ...GRID, temperature: { ...TEMPERATURE, values } });

    const { hours } = await loadOfficialForecast(BUFFALO);

    expect(hours.map(({ temperatureC }) => temperatureC)).toEqual([
      3, 3, -4, -4,
    ]);
    expect(hours.at(-1)).toEqual({
      start: new Date("2026-12-26T11:00:00Z"),
      waterMm: null,
      temperatureC: -4,
      kind: null,
    });
  });

  async function kindWith(...types: (string | null)[]) {
    const value = types.map((weather) => ({ coverage: "likely", weather }));
    const validTime = "2026-12-26T08:00:00+00:00/PT1H";
    answerWith({
      ...GRID,
      quantitativePrecipitation: {
        ...WATER,
        values: [{ validTime, value: 3 }],
      },
      temperature: { ...TEMPERATURE, values: [{ validTime, value: 3 }] },
      weather: { values: [{ validTime, value }] },
    });
    const { hours } = await loadOfficialForecast(BUFFALO);
    return hours.map(({ kind }) => kind);
  }

  it.each([
    "rain",
    "rain_showers",
    "drizzle",
    "freezing_rain",
    "freezing_drizzle",
  ])("counts %s as rain", async (type) => {
    expect(await kindWith(type)).toEqual(["rain"]);
    expect(await kindWith(type, "fog")).toEqual(["rain"]);
  });

  it.each(["snow", "snow_showers", "sleet"])(
    "counts %s as snow",
    async (type) => {
      expect(await kindWith(type)).toEqual(["snow"]);
      expect(await kindWith(type, "fog")).toEqual(["snow"]);
    },
  );

  it.each([
    [["snow", "rain"]],
    [["blowing_snow"]],
    [["fog", "thunderstorms"]],
    [[null]],
    [[]],
  ])("names no kind when the types are %j", async (types) => {
    expect(await kindWith(...types)).toEqual([null]);
  });

  it.each([
    undefined,
    { values: "none" },
    { values: [{ validTime: "tomorrow", value: [] }] },
    { values: [{ validTime: "2026-12-26T08:00:00+00:00/PT2H", value: [1] }] },
    { values: [{ validTime: "2026-12-26T08:00:00+00:00/PT2H", value: 1 }] },
  ])("has a forecast without usable types: %j", async (weather) => {
    answerWith({ ...GRID, weather });

    const { hours } = await loadOfficialForecast(BUFFALO);

    expect(hours.map(({ waterMm }) => waterMm)).toEqual([1.5, 1.5, null]);
    expect(hours.map(({ kind }) => kind)).toEqual([null, null, null]);
  });

  it("reads a value that covers more than a day", async () => {
    const values = [
      { validTime: "2026-12-26T00:00:00+00:00/P1DT6H", value: 0 },
    ];
    answerWith({ ...GRID, quantitativePrecipitation: { ...WATER, values } });

    const { hours } = await loadOfficialForecast(BUFFALO);

    expect(hours).toHaveLength(30);
    expect(hours.at(-1)?.start).toEqual(new Date("2026-12-27T05:00:00Z"));
  });

  it("has no hours when the forecast is empty", async () => {
    answerWith({
      quantitativePrecipitation: { values: [] },
      temperature: { values: [] },
    });

    const { hours } = await loadOfficialForecast(BUFFALO);

    expect(hours).toEqual([]);
  });

  it("names the nearest town", async () => {
    const town = { city: "Cheektowaga", state: "NY" };
    answerWith(GRID, { relativeLocation: { properties: town } });

    await expect(loadOfficialForecast(BUFFALO)).resolves.toMatchObject({
      town: "Cheektowaga, NY",
    });
  });

  it.each([
    {},
    { relativeLocation: null },
    { relativeLocation: { properties: { city: "Cheektowaga" } } },
  ])("has a forecast without a town for %j", async (point) => {
    answerWith(GRID, point);

    const { town, hours } = await loadOfficialForecast(BUFFALO);

    expect(town).toBeNull();
    expect(hours).toHaveLength(3);
  });

  it("does not use amounts in another unit", async () => {
    answerWith({
      ...GRID,
      quantitativePrecipitation: { ...WATER, uom: "wmoUnit:m" },
    });

    await expect(loadOfficialForecast(BUFFALO)).rejects.toThrow(
      "The Weather Service gave quantitativePrecipitation in another unit.",
    );
  });

  it.each([
    "2026-12-26T08:00:00+00:00/PT30M",
    "2026-12-26T08:00:00+00:00",
    "tomorrow/PT1H",
  ])("does not guess the time %s", async (validTime) => {
    const values = [{ validTime, value: 1 }];
    answerWith({ ...GRID, quantitativePrecipitation: { ...WATER, values } });

    await expect(loadOfficialForecast(BUFFALO)).rejects.toThrow(
      "Cannot read the time",
    );
  });

  it("fails for a place without a forecast", async () => {
    answerRequests(() => json({ title: "Data Unavailable" }, 404));

    await expect(loadOfficialForecast(BUFFALO)).rejects.toMatchObject({
      status: 404,
    });
  });
});
