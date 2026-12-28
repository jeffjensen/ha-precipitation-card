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
  values: [{ validTime: "2026-12-26T07:00:00+00:00/PT3H", value: -1.5 }],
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
    const fetchMock = answerWith({
      quantitativePrecipitation: WATER,
      temperature: TEMPERATURE,
    });

    await loadOfficialForecast(BUFFALO);

    expect(requestedUrls(fetchMock).map(({ href }) => href)).toEqual([
      "https://api.weather.gov/points/42.94,-78.73",
      GRID_URL,
    ]);
  });

  it("asks for a newer forecast each time, but not where it is", async () => {
    const fetchMock = answerWith({
      quantitativePrecipitation: WATER,
      temperature: TEMPERATURE,
    });

    await loadOfficialForecast(BUFFALO);

    const cacheModes = fetchMock.mock.calls.map(([, { cache }]) => cache);
    expect(cacheModes).toEqual(["default", "no-cache"]);
  });

  it("divides the water between its hours, but not the temperature", async () => {
    answerWith({
      quantitativePrecipitation: WATER,
      temperature: TEMPERATURE,
    });

    const { hours } = await loadOfficialForecast(BUFFALO);

    expect(hours).toEqual([
      {
        start: new Date("2026-12-26T08:00:00Z"),
        waterMm: 1.5,
        temperatureC: -1.5,
      },
      {
        start: new Date("2026-12-26T09:00:00Z"),
        waterMm: 1.5,
        temperatureC: -1.5,
      },
      {
        start: new Date("2026-12-26T10:00:00Z"),
        waterMm: null,
        temperatureC: null,
      },
    ]);
  });

  it("reads a value that covers more than a day", async () => {
    const values = [
      { validTime: "2026-12-26T00:00:00+00:00/P1DT6H", value: 0 },
    ];
    answerWith({
      quantitativePrecipitation: { ...WATER, values },
      temperature: TEMPERATURE,
    });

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
    answerWith(
      { quantitativePrecipitation: WATER, temperature: TEMPERATURE },
      { relativeLocation: { properties: town } },
    );

    await expect(loadOfficialForecast(BUFFALO)).resolves.toMatchObject({
      town: "Cheektowaga, NY",
    });
  });

  it.each([
    {},
    { relativeLocation: null },
    { relativeLocation: { properties: { city: "Cheektowaga" } } },
  ])("has a forecast without a town for %j", async (point) => {
    answerWith(
      { quantitativePrecipitation: WATER, temperature: TEMPERATURE },
      point,
    );

    const { town, hours } = await loadOfficialForecast(BUFFALO);

    expect(town).toBeNull();
    expect(hours).toHaveLength(3);
  });

  it("does not use amounts in another unit", async () => {
    answerWith({
      quantitativePrecipitation: { ...WATER, uom: "wmoUnit:m" },
      temperature: TEMPERATURE,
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
    answerWith({
      quantitativePrecipitation: { ...WATER, values },
      temperature: TEMPERATURE,
    });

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
