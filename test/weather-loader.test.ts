/**
 * Tests which service the weather of each part comes from, and what happens
 * when one of them fails.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SourceChoices } from "../src/config";
import type { HourlyWeather } from "../src/precipitation";
import {
  type Weather,
  WeatherLoader,
  type WeatherSources,
  endOfObservations,
} from "../src/weather-loader";

const PLACE = { latitude: 42.94, longitude: -78.73 };
const AUTOMATIC: SourceChoices = {
  forecast: "auto",
  past: "auto",
  snow: "auto",
};

/** 11:20 in Buffalo. */
const NOW = new Date("2026-12-26T16:20:00Z");

function hour(
  time: string,
  waterMm: number | null,
  temperatureC: number | null,
  kind: HourlyWeather["kind"] = temperatureC === null ? null : "snow",
): HourlyWeather {
  return { start: new Date(time), waterMm, temperatureC, kind };
}

const MODEL_HOURS = [
  hour("2026-12-26T15:00:00Z", 1, -1),
  hour("2026-12-26T16:00:00Z", 2, -2),
  hour("2026-12-26T17:00:00Z", 3, -3),
  hour("2026-12-26T18:00:00Z", 4, -4),
];

const WATER = new Map([
  ["2026-12-25", 18.8],
  ["2026-12-26", 0.5],
]);

const SNOW = new Map([["2026-12-25", 18.5]]);

function createSources(timeZone = "America/New_York") {
  return {
    loadModel: vi.fn<WeatherSources["loadModel"]>(() =>
      Promise.resolve({ timeZone, hours: MODEL_HOURS }),
    ),
    loadForecast: vi.fn<WeatherSources["loadForecast"]>(() =>
      Promise.resolve({
        town: "Cheektowaga, NY",
        hours: [
          hour("2026-12-26T16:00:00Z", 20, null),
          hour("2026-12-26T17:00:00Z", null, 9, "rain"),
          hour("2026-12-26T18:00:00Z", null, null),
        ],
      }),
    ),
    loadPastWater: vi.fn<WeatherSources["loadPastWater"]>(() =>
      Promise.resolve(WATER),
    ),
    loadSnowReports: vi.fn<WeatherSources["loadSnowReports"]>(() =>
      Promise.resolve(SNOW),
    ),
  };
}

async function loadAll(
  sources: WeatherSources,
  previous: Weather | null = null,
  choices = AUTOMATIC,
  now = NOW,
): Promise<Weather[]> {
  const updates: Weather[] = [];
  for await (const weather of new WeatherLoader(sources).load(
    PLACE,
    choices,
    now,
    previous,
  )) {
    updates.push(weather);
  }
  return updates;
}

async function loadLast(
  sources: WeatherSources,
  previous: Weather | null = null,
  choices = AUTOMATIC,
): Promise<Weather> {
  const last = (await loadAll(sources, previous, choices)).at(-1);
  if (!last) {
    throw new Error("The loader gave no weather.");
  }
  return last;
}

const fails = () => Promise.reject(new Error("No answer"));

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("endOfObservations", () => {
  it("waits until the services have the hour that is over", () => {
    const early = new Date("2026-12-26T16:14:59Z");
    const ready = new Date("2026-12-26T16:15:00Z");

    expect(endOfObservations(early)).toEqual(new Date("2026-12-26T15:00:00Z"));
    expect(endOfObservations(ready)).toEqual(new Date("2026-12-26T16:00:00Z"));
  });
});

describe("WeatherLoader in the lower 48 states", () => {
  it("combines the services", async () => {
    const weather = await loadLast(createSources());

    expect(weather).toEqual({
      loadedAt: NOW,
      readings: {
        timeZone: "America/New_York",
        // The last full hour, because the services report full hours.
        observedUntil: new Date("2026-12-26T16:00:00Z"),
        observedHours: [MODEL_HOURS[0]],
        observedWaterMm: WATER,
        measuredSnowCm: SNOW,
        forecastHours: [
          // The official amount, with the temperature and the kind that it does
          // not have.
          hour("2026-12-26T16:00:00Z", 20, -2),
          // Only the official temperature, because the kind belongs to the water,
          // and then an official hour without any value.
          hour("2026-12-26T17:00:00Z", 3, 9),
          MODEL_HOURS[3],
        ],
      },
      sources: ["openMeteo", "weatherService", "iowaState", "acis", "cocorahs"],
      failedSources: [],
      town: "Cheektowaga, NY",
    });
  });

  it("uses the temperature and the kind of the official forecast", async () => {
    // Freezing rain, so that the temperature does not suggest the kind.
    const official = hour("2026-12-26T17:00:00Z", 30, -9, "rain");
    const sources = createSources();
    sources.loadForecast.mockResolvedValue({ town: null, hours: [official] });

    const { readings } = await loadLast(sources);

    expect(readings.forecastHours).toEqual([
      MODEL_HOURS[1],
      official,
      MODEL_HOURS[3],
    ]);
  });

  it("asks Open-Meteo for the kind that the forecast does not name", async () => {
    const official = hour("2026-12-26T17:00:00Z", 30, 9, null);
    const sources = createSources();
    sources.loadForecast.mockResolvedValue({ town: null, hours: [official] });

    const { readings } = await loadLast(sources);

    expect(readings.forecastHours[1]).toEqual({ ...official, kind: "snow" });
  });

  it("counts an hour as forecast until the services have it", async () => {
    // The services do not know yet what fell from 15:00 to 16:00.
    const now = new Date("2026-12-26T16:14:00Z");
    const updates = await loadAll(createSources(), null, AUTOMATIC, now);
    const readings = updates.at(-1)?.readings;

    expect(readings?.observedUntil).toEqual(new Date("2026-12-26T15:00:00Z"));
    expect(readings?.observedHours).toEqual([]);
    expect(readings?.forecastHours[0]).toEqual(MODEL_HOURS[0]);
  });

  it("does not wait for the snow reports, which can take long", async () => {
    let answer: (snow: typeof SNOW) => void = () => undefined;
    const sources = createSources();
    sources.loadSnowReports.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const updates = new WeatherLoader(sources).load(
      PLACE,
      AUTOMATIC,
      NOW,
      null,
    );

    const first = await updates.next();
    expect(first.value?.readings.measuredSnowCm.size).toBe(0);
    expect(first.value?.sources).not.toContain("acis");

    answer(SNOW);
    const second = await updates.next();
    expect(second.value?.readings.measuredSnowCm).toBe(SNOW);
    expect((await updates.next()).done).toBe(true);
  });

  it("shows the earlier snow reports until the new ones arrive", async () => {
    const previous = await loadLast(createSources());
    const newer = new Map([["2026-12-25", 20]]);
    const sources = createSources();
    sources.loadSnowReports.mockResolvedValue(newer);

    const updates = await loadAll(sources, previous);

    const reports = updates.map(({ readings }) => readings.measuredSnowCm);
    expect(reports).toEqual([SNOW, newer]);
  });

  it("names only the services that gave data", async () => {
    const sources = createSources();
    sources.loadForecast.mockResolvedValue({ town: null, hours: [] });
    sources.loadPastWater.mockResolvedValue(new Map());
    sources.loadSnowReports.mockResolvedValue(new Map());

    const weather = await loadLast(sources);

    expect(weather.sources).toEqual(["openMeteo"]);
    expect(weather.failedSources).toEqual([]);
  });
});

describe("WeatherLoader and the town", () => {
  it("knows the town from the first update", async () => {
    const updates = await loadAll(createSources());

    expect(updates.map(({ town }) => town)).toEqual([
      "Cheektowaga, NY",
      "Cheektowaga, NY",
    ]);
  });

  it("keeps the town when the Weather Service fails later", async () => {
    const previous = await loadLast(createSources());
    const sources = createSources();
    sources.loadForecast.mockImplementation(fails);

    expect((await loadLast(sources, previous)).town).toBe("Cheektowaga, NY");
    expect((await loadLast(sources)).town).toBeNull();
  });

  it("does not ask for the town when the user turned the service off", async () => {
    const sources = createSources();
    const choices: SourceChoices = { ...AUTOMATIC, forecast: "open_meteo" };

    expect((await loadLast(sources, null, choices)).town).toBeNull();
    expect(sources.loadForecast).not.toHaveBeenCalled();
  });
});

describe("WeatherLoader with the choices of the user", () => {
  it("uses the forecast of Open-Meteo", async () => {
    const sources = createSources();
    const choices: SourceChoices = { ...AUTOMATIC, forecast: "open_meteo" };

    const weather = await loadLast(sources, null, choices);

    expect(weather.readings.forecastHours).toEqual(MODEL_HOURS.slice(1));
    expect(weather.sources).toEqual([
      "openMeteo",
      "iowaState",
      "acis",
      "cocorahs",
    ]);
    expect(sources.loadForecast).not.toHaveBeenCalled();
  });

  it("uses the past water of Open-Meteo", async () => {
    const sources = createSources();
    const choices: SourceChoices = { ...AUTOMATIC, past: "open_meteo" };

    const weather = await loadLast(sources, null, choices);

    expect(weather.readings.observedWaterMm.size).toBe(0);
    expect(weather.readings.measuredSnowCm).toBe(SNOW);
    expect(weather.sources).not.toContain("iowaState");
    expect(sources.loadPastWater).not.toHaveBeenCalled();
  });

  it("estimates the snow", async () => {
    const sources = createSources();
    const choices: SourceChoices = { ...AUTOMATIC, snow: "estimate" };

    const weather = await loadLast(sources, null, choices);

    expect(weather.readings.measuredSnowCm.size).toBe(0);
    expect(weather.readings.observedWaterMm).toBe(WATER);
    expect(weather.sources).toEqual([
      "openMeteo",
      "weatherService",
      "iowaState",
    ]);
    expect(sources.loadSnowReports).not.toHaveBeenCalled();
  });

  it("does not report a service that is off as failed", async () => {
    const sources = createSources();
    sources.loadForecast.mockImplementation(fails);
    sources.loadPastWater.mockImplementation(fails);
    sources.loadSnowReports.mockImplementation(fails);

    const weather = await loadLast(sources, null, {
      forecast: "open_meteo",
      past: "open_meteo",
      snow: "estimate",
    });

    expect(weather.sources).toEqual(["openMeteo"]);
    expect(weather.failedSources).toEqual([]);
  });
});

describe("WeatherLoader in other places", () => {
  it("asks only Open-Meteo outside the United States", async () => {
    const sources = createSources("America/Toronto");

    const { readings, sources: used } = await loadLast(sources);

    expect(used).toEqual(["openMeteo"]);
    expect(readings.forecastHours).toEqual(MODEL_HOURS.slice(1));
    expect(sources.loadForecast).not.toHaveBeenCalled();
    expect(sources.loadPastWater).not.toHaveBeenCalled();
    expect(sources.loadSnowReports).not.toHaveBeenCalled();
  });

  it("does not ask for radar water in Alaska", async () => {
    const sources = createSources("America/Anchorage");

    const { sources: used } = await loadLast(sources);

    expect(used).toEqual(["openMeteo", "weatherService", "acis", "cocorahs"]);
    expect(sources.loadPastWater).not.toHaveBeenCalled();
  });

  it("keeps an hour that is partly over in both lists", async () => {
    // In India, the hours begin at 30 minutes past the hour in UTC.
    const running = hour("2026-12-26T15:30:00Z", 1, 20);
    const sources = createSources();
    sources.loadModel.mockResolvedValue({
      timeZone: "Asia/Kolkata",
      hours: [running],
    });

    const { readings } = await loadLast(sources);

    expect(readings.observedHours).toEqual([running]);
    expect(readings.forecastHours).toEqual([running]);
  });
});

describe("WeatherLoader when a service fails", () => {
  it("uses Open-Meteo instead, and names the service", async () => {
    const sources = createSources();
    sources.loadForecast.mockImplementation(fails);
    sources.loadPastWater.mockImplementation(fails);
    sources.loadSnowReports.mockImplementation(fails);

    const { readings, ...weather } = await loadLast(sources);

    expect(weather.sources).toEqual(["openMeteo"]);
    expect([...weather.failedSources].sort()).toEqual([
      "acis",
      "iowaState",
      "weatherService",
    ]);
    expect(readings.forecastHours).toEqual(MODEL_HOURS.slice(1));
    expect(readings.observedWaterMm.size).toBe(0);
    expect(readings.measuredSnowCm.size).toBe(0);
    expect(console.warn).toHaveBeenCalledTimes(3);
  });

  it("keeps the earlier reports of the days that were over", async () => {
    const previous = await loadLast(createSources());
    const sources = createSources();
    sources.loadPastWater.mockImplementation(fails);
    sources.loadSnowReports.mockImplementation(fails);

    const { readings, sources: used } = await loadLast(sources, previous);

    // The earlier water of today is too old, because more can have fallen.
    expect([...readings.observedWaterMm]).toEqual([["2026-12-25", 18.8]]);
    expect(readings.measuredSnowCm).toEqual(SNOW);
    expect(used).toContain("iowaState");
  });

  it.each([
    // In Central time, it is 23:20 on December 26, and then 0:20.
    ["America/New_York", "2026-12-27T05:20:00Z", ["2026-12-25"]],
    ["America/New_York", "2026-12-27T06:20:00Z", ["2026-12-25", "2026-12-26"]],
    // The day of Iowa State is over, but not the one of the place.
    ["America/Los_Angeles", "2026-12-27T06:20:00Z", ["2026-12-25"]],
  ])(
    "keeps in %s at %s only the water of days that are over everywhere",
    async (timeZone, time, dates) => {
      const weather = await loadLast(createSources(timeZone));
      const observedUntil = endOfObservations(new Date(time));
      const previous = {
        ...weather,
        readings: { ...weather.readings, observedUntil },
      };
      const sources = createSources(timeZone);
      sources.loadPastWater.mockImplementation(fails);

      const { readings } = await loadLast(sources, previous);

      expect([...readings.observedWaterMm.keys()]).toEqual(dates);
    },
  );

  it("fails without Open-Meteo", async () => {
    const sources = createSources();
    sources.loadModel.mockImplementation(fails);

    await expect(loadAll(sources)).rejects.toThrow("No answer");
  });
});
