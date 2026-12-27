/**
 * Tests when the card asks for new weather, and that all cards of a page share
 * the answer.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SourceChoices } from "../src/config";
import { type WeatherFeed, WeatherFeeds } from "../src/weather-feed";
import type { Weather, WeatherLoader } from "../src/weather-loader";
import { WeatherStorage } from "../src/weather-storage";
import { SAMPLE_NOW, SAMPLE_READINGS, createWeather } from "./sample-readings";

const PLACE = { latitude: 42.94, longitude: -78.73 };
const AUTOMATIC: SourceChoices = {
  forecast: "auto",
  past: "auto",
  snow: "auto",
};
const MINUTE_MS = 60_000;

type Load = WeatherLoader["load"];

const load = vi.fn<Load>();
let stops: (() => void)[] = [];

function createFeeds(): WeatherFeeds {
  const loader = { load } as unknown as WeatherLoader;
  return new WeatherFeeds(loader, new WeatherStorage(() => localStorage));
}

function newWeather(changes: Partial<Weather> = {}): Weather {
  return {
    ...createWeather(SAMPLE_READINGS),
    loadedAt: new Date(),
    ...changes,
  };
}

/** Follows a feed until the test ends or stops it. */
function follow(feed: WeatherFeed) {
  const stop = feed.subscribe(() => undefined);
  stops.push(stop);
  return { stop };
}

/** Follows a feed, and collects what it says at each of its calls. */
function recordSteps(feed: WeatherFeed) {
  const steps: Pick<WeatherFeed, "isLoading" | "weather" | "hasFailed">[] = [];
  stops.push(
    feed.subscribe(() => {
      const { isLoading, weather, hasFailed } = feed;
      steps.push({ isLoading, weather, hasFailed });
    }),
  );
  return steps;
}

function setVisibility(state: DocumentVisibilityState): void {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
  document.dispatchEvent(new Event("visibilitychange"));
}

async function passMinutes(minutes: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(minutes * MINUTE_MS);
}

beforeEach(() => {
  vi.useFakeTimers({ now: SAMPLE_NOW });
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(Math, "random").mockReturnValue(0);
  load.mockReset();
  load.mockImplementation(async function* () {
    yield await Promise.resolve(newWeather());
  });
});

afterEach(() => {
  for (const stop of stops) {
    stop();
  }
  stops = [];
  vi.restoreAllMocks();
  vi.useRealTimers();
  localStorage.clear();
});

describe("WeatherFeeds", () => {
  it("shares one feed, and sends only the rounded place", async () => {
    const feeds = createFeeds();
    const feed = feeds.feedFor(
      { latitude: 42.940512, longitude: -78.732 },
      AUTOMATIC,
    );

    expect(feeds.feedFor(PLACE, AUTOMATIC)).toBe(feed);
    expect(feeds.feedFor({ ...PLACE, latitude: 42.95 }, AUTOMATIC)).not.toBe(
      feed,
    );

    follow(feed);
    follow(feed);
    await passMinutes(0);
    expect(load).toHaveBeenCalledExactlyOnceWith(
      PLACE,
      AUTOMATIC,
      SAMPLE_NOW,
      null,
    );
  });

  it.each([
    { ...AUTOMATIC, forecast: "open_meteo" },
    { ...AUTOMATIC, past: "open_meteo" },
    { ...AUTOMATIC, snow: "estimate" },
  ] satisfies SourceChoices[])(
    "keeps the weather of the choices %j apart",
    async (choices) => {
      follow(createFeeds().feedFor(PLACE, AUTOMATIC));
      await passMinutes(0);

      // The browser still has the weather of the services that are now off.
      const feed = createFeeds().feedFor(PLACE, choices);
      expect(feed.weather).toBeNull();

      follow(feed);
      await passMinutes(0);
      expect(load).toHaveBeenLastCalledWith(PLACE, choices, SAMPLE_NOW, null);
    },
  );
});

describe("WeatherFeed", () => {
  it("asks only when a card follows it", async () => {
    const feed = createFeeds().feedFor(PLACE, AUTOMATIC);
    await passMinutes(120);
    expect(load).not.toHaveBeenCalled();
    expect(feed.weather).toBeNull();

    follow(feed);
    await passMinutes(0);
    expect(load).toHaveBeenCalledOnce();
    expect(feed.weather).toEqual(newWeather());
  });

  it("tells the cards about each step of the loading", async () => {
    const first = newWeather({ sources: ["openMeteo"] });
    const second = newWeather();
    load.mockImplementation(async function* () {
      yield await Promise.resolve(first);
      yield await Promise.resolve(second);
    });
    const feed = createFeeds().feedFor(PLACE, AUTOMATIC);
    const seen = recordSteps(feed);

    await passMinutes(0);

    expect(seen).toEqual([
      { isLoading: true, weather: null, hasFailed: false },
      { isLoading: true, weather: first, hasFailed: false },
      { isLoading: true, weather: second, hasFailed: false },
      { isLoading: false, weather: second, hasFailed: false },
    ]);
  });

  it("does not claim to load after a failure", async () => {
    load.mockImplementation(() => {
      throw new Error("No answer");
    });
    const seen = recordSteps(createFeeds().feedFor(PLACE, AUTOMATIC));

    await passMinutes(0);

    expect(seen).toEqual([
      { isLoading: true, weather: null, hasFailed: false },
      { isLoading: false, weather: null, hasFailed: true },
    ]);
  });

  it("asks again when the last hour is observed, until no card is left", async () => {
    // The first answer is of 19:00, before the observations of 18:00 arrive.
    const { stop } = follow(createFeeds().feedFor(PLACE, AUTOMATIC));
    await passMinutes(14);
    expect(load).toHaveBeenCalledTimes(1);
    await passMinutes(1);
    expect(load).toHaveBeenCalledTimes(2);
    await passMinutes(59);
    expect(load).toHaveBeenCalledTimes(2);
    await passMinutes(1);
    expect(load).toHaveBeenCalledTimes(3);

    stop();
    await passMinutes(240);
    expect(load).toHaveBeenCalledTimes(3);
  });

  it("does not ask at the same moment as every other page", async () => {
    vi.mocked(Math.random).mockReturnValue(0.5);
    follow(createFeeds().feedFor(PLACE, AUTOMATIC));

    await passMinutes(17);
    expect(load).toHaveBeenCalledTimes(1);
    await passMinutes(1);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("uses the weather in the browser after a reload", async () => {
    const { stop } = follow(createFeeds().feedFor(PLACE, AUTOMATIC));
    await passMinutes(10);
    stop();

    const reloaded = createFeeds().feedFor(PLACE, AUTOMATIC);
    expect(reloaded.weather?.loadedAt).toEqual(SAMPLE_NOW);
    follow(reloaded);
    await passMinutes(4);
    expect(load).toHaveBeenCalledTimes(1);
    await passMinutes(1);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("waits while nobody sees the page", async () => {
    setVisibility("hidden");
    follow(createFeeds().feedFor(PLACE, AUTOMATIC));
    await passMinutes(120);
    expect(load).not.toHaveBeenCalled();

    setVisibility("visible");
    await passMinutes(0);
    expect(load).toHaveBeenCalledTimes(1);

    // The weather is still new, so another look at the page changes nothing.
    setVisibility("hidden");
    setVisibility("visible");
    await passMinutes(0);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("keeps the old weather when it cannot load, and tries again", async () => {
    const feed = createFeeds().feedFor(PLACE, AUTOMATIC);
    follow(feed);
    await passMinutes(0);
    const old = feed.weather;
    load.mockImplementationOnce(() => {
      throw new Error("No answer");
    });

    await passMinutes(15);
    expect(feed.hasFailed).toBe(true);
    expect(feed.failure).toBe(
      "the card could not read the answer of Open-Meteo.",
    );
    expect(feed.weather).toBe(old);

    await passMinutes(9);
    expect(load).toHaveBeenCalledTimes(2);
    await passMinutes(1);
    expect(load).toHaveBeenCalledTimes(3);
    expect(load.mock.lastCall?.[3]).toBe(old);
    expect(feed.hasFailed).toBe(false);
  });

  it("asks again when someone corrects a clock that was ahead", async () => {
    const dayMs = 24 * 60 * MINUTE_MS;
    vi.setSystemTime(SAMPLE_NOW.getTime() + dayMs);
    follow(createFeeds().feedFor(PLACE, AUTOMATIC));
    await passMinutes(0);

    vi.setSystemTime(SAMPLE_NOW);
    await passMinutes(15);
    expect(load).toHaveBeenCalledTimes(2);

    // The same after a failure.
    load.mockImplementation(() => {
      throw new Error("No answer");
    });
    vi.setSystemTime(SAMPLE_NOW.getTime() + dayMs);
    await passMinutes(60);
    expect(load).toHaveBeenCalledTimes(3);
    vi.setSystemTime(SAMPLE_NOW);
    await passMinutes(10);
    expect(load).toHaveBeenCalledTimes(4);
  });

  it("asks sooner when one of the services failed", async () => {
    vi.setSystemTime(new Date("2026-12-25T19:20:00Z"));
    load.mockImplementationOnce(async function* () {
      yield await Promise.resolve(newWeather({ failedSources: ["acis"] }));
    });
    follow(createFeeds().feedFor(PLACE, AUTOMATIC));

    await passMinutes(10);
    expect(load).toHaveBeenCalledTimes(2);
    await passMinutes(44);
    expect(load).toHaveBeenCalledTimes(2);
    await passMinutes(1);
    expect(load).toHaveBeenCalledTimes(3);
  });

  it("does not ask again when the last card leaves during the loading", async () => {
    let answer: (weather: Weather) => void = () => undefined;
    load.mockImplementationOnce(async function* () {
      yield await new Promise<Weather>((resolve) => {
        answer = resolve;
      });
    });
    const { stop } = follow(createFeeds().feedFor(PLACE, AUTOMATIC));
    await passMinutes(0);

    stop();
    answer(newWeather());
    await passMinutes(180);

    expect(load).toHaveBeenCalledTimes(1);
  });

  it("does not ask twice while it waits for an answer", async () => {
    load.mockImplementation(async function* () {
      yield await new Promise<Weather>(() => undefined);
    });
    follow(createFeeds().feedFor(PLACE, AUTOMATIC));

    await passMinutes(120);
    setVisibility("visible");
    await passMinutes(0);
    expect(load).toHaveBeenCalledTimes(1);
  });
});
