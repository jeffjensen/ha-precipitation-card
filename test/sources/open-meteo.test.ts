/**
 * Tests how the card asks Open-Meteo, and how it reads the answer.
 */
import { describe, expect, it } from "vitest";

import {
  UnknownTimeZoneError,
  loadModelWeather,
} from "../../src/sources/open-meteo";
import {
  BUFFALO,
  answerRequests,
  json,
  requestedUrls,
  useAnswers,
} from "./answers";

/** A part of a real answer for the airport of Buffalo. */
const ANSWER = {
  latitude: 42.943928,
  longitude: -78.71205,
  utc_offset_seconds: -18000,
  timezone: "America/New_York",
  hourly_units: { time: "unixtime", precipitation: "mm", temperature_2m: "°C" },
  hourly: {
    // Midnight, 1:00, and 2:00 on December 25 in Buffalo.
    time: [1798174800, 1798178400, 1798182000],
    precipitation: [0.3, 0.8, null],
    temperature_2m: [-1.2, -1.6, null],
  },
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
      hourly: "precipitation,temperature_2m",
      past_days: "30",
      forecast_days: "16",
      timezone: "auto",
      timeformat: "unixtime",
    });
  });

  it("counts each amount for the hour before its time", async () => {
    answerRequests(() => json(ANSWER));

    const { timeZone, hours } = await loadModelWeather(BUFFALO);

    expect(timeZone).toBe("America/New_York");
    expect(hours).toEqual([
      {
        start: new Date("2026-12-25T04:00:00Z"),
        waterMm: 0.3,
        temperatureC: -1.2,
      },
      {
        start: new Date("2026-12-25T05:00:00Z"),
        waterMm: 0.8,
        temperatureC: -1.6,
      },
      {
        start: new Date("2026-12-25T06:00:00Z"),
        waterMm: null,
        temperatureC: null,
      },
    ]);
  });

  it.each([{ precipitation: "inch" }, { temperature_2m: "°F" }])(
    "does not use amounts in another unit: %j",
    async (unit) => {
      const units = { ...ANSWER.hourly_units, ...unit };
      answerRequests(() => json({ ...ANSWER, hourly_units: units }));

      await expect(loadModelWeather(BUFFALO)).rejects.toThrow(
        "Open-Meteo answered in other units.",
      );
    },
  );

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
    const hourly = { time: [], precipitation: [], temperature_2m: [] };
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
    [{ ...ANSWER, hourly: {} }, "The answer has no list precipitation."],
    [{ ...ANSWER, timezone: 5 }, "The answer has no text timezone."],
  ])("explains what the answer %# does not have", async (answer, message) => {
    answerRequests(() => json(answer));

    await expect(loadModelWeather(BUFFALO)).rejects.toThrow(message);
  });
});
