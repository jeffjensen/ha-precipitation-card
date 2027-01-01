/**
 * Tests how the card asks Open-Meteo, and how it reads the answer.
 */
import { describe, expect, it, vi } from "vitest";

import {
  UnknownTimeZoneError,
  loadModelWeather,
} from "../../src/sources/open-meteo";
import {
  BUFFALO,
  answerRequests,
  breakOff,
  json,
  requestedUrls,
  useAnswers,
} from "./answers";

type Hours = Readonly<Record<string, readonly unknown[]>>;

/** Adds the model to the name of each value, as the service does for two. */
function withModel<Value>(
  model: string,
  values: Readonly<Record<string, Value>>,
): Record<string, Value> {
  return Object.fromEntries(
    Object.entries(values).map(([name, value]) => [`${name}_${model}`, value]),
  );
}

function hourlyOf(time: readonly number[], best: Hours, second: Hours) {
  return {
    time,
    ...withModel("best_match", best),
    ...withModel("ecmwf_ifs", second),
  };
}

const UNITS = {
  precipitation: "mm",
  snowfall: "cm",
  temperature_2m: "°C",
  wet_bulb_temperature_2m: "°C",
};

/**
 * A part of a real answer for the airport of Buffalo, with invented weather. The
 * wet-bulb temperatures of the first two hours suggest the other kind, and the
 * second model has another amount and another temperature.
 */
const ANSWER = {
  latitude: 42.943928,
  longitude: -78.71205,
  utc_offset_seconds: -18000,
  timezone: "America/New_York",
  hourly_units: {
    time: "unixtime",
    ...withModel("best_match", UNITS),
    ...withModel("ecmwf_ifs", UNITS),
  },
  hourly: hourlyOf(
    // Midnight, 1:00, and 2:00 on December 25 in Buffalo.
    [1798174800, 1798178400, 1798182000],
    {
      precipitation: [0.3, 0.8, null],
      snowfall: [0.21, 0, null],
      temperature_2m: [2.4, 0.9, null],
      wet_bulb_temperature_2m: [0.8, 0.1, null],
    },
    {
      precipitation: [1, 2, null],
      snowfall: [0.7, 0, null],
      temperature_2m: [-3, 6, null],
      wet_bulb_temperature_2m: [-4, 5, null],
    },
  ),
};

useAnswers();

describe("loadModelWeather", () => {
  it("asks for the longest chart, whatever the options are", async () => {
    const fetchMock = answerRequests(() => json(ANSWER));

    await loadModelWeather(BUFFALO);

    const [url] = requestedUrls(fetchMock);
    expect(url?.origin).toBe("https://api.open-meteo.com");
    expect(Object.fromEntries(url?.searchParams ?? [])).toEqual({
      latitude: "42.94",
      longitude: "-78.73",
      hourly: "precipitation,snowfall,temperature_2m,wet_bulb_temperature_2m",
      past_days: "31",
      forecast_days: "16",
      models: "best_match,ecmwf_ifs",
      timezone: "auto",
      timeformat: "unixtime",
    });
    expect(requestedUrls(fetchMock)).toHaveLength(1);
  });

  it("counts water for the hour before its time, and a temperature for the one after", async () => {
    answerRequests(() => json(ANSWER));

    const { timeZone, hours } = await loadModelWeather(BUFFALO);

    expect(timeZone).toBe("America/New_York");
    expect(hours).toEqual([
      {
        start: new Date("2026-12-25T04:00:00Z"),
        waterMm: 0.3,
        temperatureC: null,
        kind: "snow",
      },
      {
        start: new Date("2026-12-25T05:00:00Z"),
        waterMm: 0.8,
        temperatureC: 2.4,
        kind: "rain",
      },
      {
        start: new Date("2026-12-25T06:00:00Z"),
        waterMm: null,
        temperatureC: 0.9,
        kind: null,
      },
    ]);
  });

  /** The water in mm, and the snowfall in cm. */
  type Model = readonly [waterMm: number | null, snowfallCm: number | null];

  const RAIN: Model = [1, 0];
  const SNOW: Model = [1, 0.7];
  const DRY: Model = [0, 0];

  async function kindOf(
    best: Model,
    second: Model,
    wetBulbC: number | null,
    timezone = "Europe/Stockholm",
  ) {
    const hoursOf = ([waterMm, snowfallCm]: Model, wetBulb: number | null) => ({
      precipitation: [waterMm],
      snowfall: [snowfallCm],
      temperature_2m: [1],
      wet_bulb_temperature_2m: [wetBulb],
    });
    // The wet-bulb temperature of the second model is for other weather.
    const wetBulbOfSecond = wetBulbC === null ? null : -wetBulbC;
    const hourly = hourlyOf(
      [1798174800],
      hoursOf(best, wetBulbC),
      hoursOf(second, wetBulbOfSecond),
    );
    answerRequests(() => json({ ...ANSWER, timezone, hourly }));
    const { hours } = await loadModelWeather(BUFFALO);
    return hours[0]?.kind;
  }

  it.each([
    ["rain", RAIN, -5],
    ["snow", SNOW, 5],
  ] as const)(
    "believes two models that both have %s, whatever the wet-bulb temperature is",
    async (kind, model, wetBulbC) => {
      expect(await kindOf(model, model, wetBulbC)).toBe(kind);
    },
  );

  // 5/9 of a degree Celsius are exactly 33°F.
  it.each([
    ["only the first has snow", SNOW, RAIN],
    ["only the second has snow", RAIN, SNOW],
    ["the first is dry", DRY, SNOW],
    ["the second is dry", RAIN, DRY],
    ["the second has no data", RAIN, [null, null]],
    ["the first does not tell its snow", [1, null], RAIN],
    ["the second does not tell its snow", RAIN, [1, null]],
    ["the second does not tell its water", SNOW, [null, 0.7]],
    ["both are dry", DRY, DRY],
    ["both have no data", [null, null], [null, null]],
  ] as const)(
    "asks the wet-bulb temperature when %s",
    async (_name, best, second) => {
      expect(await kindOf(best, second, 0.5)).toBe("snow");
      expect(await kindOf(best, second, 5 / 9)).toBe("rain");
    },
  );

  it("believes the first model without a wet-bulb temperature", async () => {
    expect(await kindOf(SNOW, RAIN, null)).toBe("snow");
    expect(await kindOf(DRY, SNOW, null)).toBeNull();
  });

  it("needs no second opinion in the lower 48 states", async () => {
    const buffalo = "America/New_York";

    expect(await kindOf(RAIN, SNOW, -5, buffalo)).toBe("rain");
    expect(await kindOf(SNOW, RAIN, 5, buffalo)).toBe("snow");
    expect(await kindOf(DRY, SNOW, 5, buffalo)).toBe("rain");
  });

  // 0.42 cm of snow are 0.6 mm of water.
  it.each([
    ["more rain than snow", [1.3, 0.42], -5, "rain"],
    ["more snow than rain", [1.1, 0.42], 5, "snow"],
  ] as const)(
    "counts the larger part of an hour with %s",
    async (_name, model, wetBulbC, kind) => {
      expect(await kindOf(model, model, wetBulbC)).toBe(kind);
    },
  );

  // The division by 0.7 gives a little more than 0.1 and 0.2 mm of water, and a
  // little less than 0.3 mm.
  it.each([
    [0.2, 0.07],
    [0.4, 0.14],
    [0.6, 0.21],
  ])(
    "asks the wet-bulb temperature when half of %f mm is snow",
    async (waterMm, snowfall) => {
      const half: Model = [waterMm, snowfall];

      expect(await kindOf(half, half, 0.5)).toBe("snow");
      expect(await kindOf(half, half, 0.6)).toBe("rain");
    },
  );

  it.each([
    { precipitation_best_match: "inch" },
    { snowfall_best_match: "inch" },
    { temperature_2m_best_match: "°F" },
    { wet_bulb_temperature_2m_best_match: "°F" },
  ])("does not use amounts in another unit: %j", async (unit) => {
    const units = { ...ANSWER.hourly_units, ...unit };
    answerRequests(() => json({ ...ANSWER, hourly_units: units }));

    await expect(loadModelWeather(BUFFALO)).rejects.toThrow(
      "Open-Meteo answered in other units.",
    );
  });

  describe("without the second model", () => {
    /** Both models have rain in this hour, and the wet bulb suggests snow. */
    const RAIN_BELOW_FREEZING = {
      precipitation: [1],
      snowfall: [0],
      temperature_2m: [0.5],
      wet_bulb_temperature_2m: [-0.5],
    };
    const FAR_AWAY = { ...ANSWER, timezone: "Europe/Stockholm" };
    const HOURLY = hourlyOf(
      [1798174800],
      RAIN_BELOW_FREEZING,
      RAIN_BELOW_FREEZING,
    );

    it.each([
      [{}, "rain"],
      [{ precipitation_ecmwf_ifs: "inch" }, "snow"],
      [{ snowfall_ecmwf_ifs: "inch" }, "snow"],
      [{ snowfall_ecmwf_ifs: undefined }, "snow"],
      [{ temperature_2m_ecmwf_ifs: "°F" }, "rain"],
    ])("has the units %j, and the hour is %s", async (unit, kind) => {
      const units = { ...ANSWER.hourly_units, ...unit };
      answerRequests(() =>
        json({ ...FAR_AWAY, hourly_units: units, hourly: HOURLY }),
      );

      const { hours } = await loadModelWeather(BUFFALO);

      expect(hours).toMatchObject([{ waterMm: 1, kind }]);
    });

    it.each(["precipitation_ecmwf_ifs", "snowfall_ecmwf_ifs"])(
      "loads the weather without the list %s",
      async (name) => {
        const hourly = { ...HOURLY, [name]: undefined };
        answerRequests(() => json({ ...FAR_AWAY, hourly }));

        const { hours } = await loadModelWeather(BUFFALO);

        expect(hours).toMatchObject([{ waterMm: 1, kind: "snow" }]);
      },
    );

    // The service gives a 400 when it no longer knows the model.
    it.each([400, 500, 503])(
      "asks again after the error %i for both models",
      async (status) => {
        const warn = vi.spyOn(console, "warn").mockReturnValue();
        const time = [1798174800, 1798178400];
        const hourly = { time, ...RAIN_BELOW_FREEZING };
        const fetchMock = answerRequests((url) =>
          url.searchParams.get("models") === "best_match"
            ? json({ ...FAR_AWAY, hourly_units: UNITS, hourly })
            : json({ error: true }, status),
        );

        const { hours } = await loadModelWeather(BUFFALO);

        expect(hours).toMatchObject([
          { waterMm: 1, temperatureC: null, kind: "snow" },
          { waterMm: null, temperatureC: 0.5, kind: null },
        ]);
        expect(requestedUrls(fetchMock)).toHaveLength(2);
        expect(warn).toHaveBeenCalledOnce();
        warn.mockRestore();
      },
    );

    // The service sends the status 200 before it reads the data of the models.
    // When that fails, it adds a text about the error, and closes the connection.
    it.each([
      ["is not JSON", () => new Response('{"hourly":Unexpected error')],
      ["breaks off", () => breakOff("Unexpected error")],
    ])("asks again after an answer that %s", async (_name, answer) => {
      const warn = vi.spyOn(console, "warn").mockReturnValue();
      const hourly = { time: [1798174800], ...RAIN_BELOW_FREEZING };
      const fetchMock = answerRequests((url) =>
        url.searchParams.get("models") === "best_match"
          ? json({ ...FAR_AWAY, hourly_units: UNITS, hourly })
          : answer(),
      );

      const { hours } = await loadModelWeather(BUFFALO);

      expect(hours).toMatchObject([{ waterMm: 1, kind: "snow" }]);
      expect(requestedUrls(fetchMock)).toHaveLength(2);
      warn.mockRestore();
    });

    it("does not ask a third time", async () => {
      const warn = vi.spyOn(console, "warn").mockReturnValue();
      const fetchMock = answerRequests(() => json({}, 503));

      await expect(loadModelWeather(BUFFALO)).rejects.toThrow(
        "api.open-meteo.com answered with the error 503.",
      );
      expect(requestedUrls(fetchMock)).toHaveLength(2);
      warn.mockRestore();
    });

    it("does not ask again after too many requests", async () => {
      const fetchMock = answerRequests(() => json({}, 429));

      await expect(loadModelWeather(BUFFALO)).rejects.toThrow(
        "api.open-meteo.com answered with the error 429.",
      );
      expect(requestedUrls(fetchMock)).toHaveLength(1);
    });

    it("does not ask again without an answer", async () => {
      const fetchMock = answerRequests(() => {
        throw new TypeError("Failed to fetch");
      });

      await expect(loadModelWeather(BUFFALO)).rejects.toThrow(
        "api.open-meteo.com did not answer.",
      );
      expect(requestedUrls(fetchMock)).toHaveLength(1);
    });
  });

  it("reads times in milliseconds like times in seconds", async () => {
    answerRequests(() => json(ANSWER));
    const expected = await loadModelWeather(BUFFALO);
    const time = ANSWER.hourly.time.map((seconds) => seconds * 1000);
    answerRequests(() =>
      json({ ...ANSWER, hourly: { ...ANSWER.hourly, time } }),
    );

    const weather = await loadModelWeather(BUFFALO);

    expect(weather).toEqual(expected);
  });

  // The numbers are hours and microseconds since 1970, and one that is too large
  // for any date.
  it.each(["2026-12-25T00:00", null, 499_493, 1_798_174_800_000_000, 1e20])(
    "does not use the answer when a time is %j",
    async (time) => {
      const hourly = { ...ANSWER.hourly, time: [1798174800, time, 1798182000] };
      answerRequests(() => json({ ...ANSWER, hourly }));

      await expect(loadModelWeather(BUFFALO)).rejects.toThrow(
        "Open-Meteo answered with an unknown time.",
      );
    },
  );

  it("does not use an answer without hours", async () => {
    const nothing = {
      precipitation: [],
      snowfall: [],
      temperature_2m: [],
      wet_bulb_temperature_2m: [],
    };
    const hourly = hourlyOf([], nothing, nothing);
    answerRequests(() => json({ ...ANSWER, hourly }));

    await expect(loadModelWeather(BUFFALO)).rejects.toThrow(
      "Open-Meteo answered without hours.",
    );
  });

  it("does not use a time zone that the browser does not know", async () => {
    const timezone = "America/New_Zone_2027";
    answerRequests(() => json({ ...ANSWER, timezone }));

    const request = loadModelWeather(BUFFALO);

    await expect(request).rejects.toThrow(UnknownTimeZoneError);
    // The name of the time zone would tell roughly where the place is.
    await expect(request).rejects.toThrow(
      /^The browser does not know the time zone of the place\.$/,
    );
  });

  it.each([
    [[], "The answer has no object of Open-Meteo."],
    [{ ...ANSWER, hourly: null }, "The answer has no object hourly."],
    [
      { ...ANSWER, hourly: {} },
      "The answer has no list precipitation_best_match.",
    ],
    [{ ...ANSWER, timezone: 5 }, "The answer has no text timezone."],
  ])("explains what the answer %# does not have", async (answer, message) => {
    answerRequests(() => json(answer));

    await expect(loadModelWeather(BUFFALO)).rejects.toThrow(message);
  });
});
