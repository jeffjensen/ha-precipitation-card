/**
 * Tests when the card asks for new weather, and that all cards of a page share
 * the answer.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { LoadIntervals, SourceChoices } from "../src/config";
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
const USUAL: LoadIntervals = { refreshHours: 1, retryMinutes: 10 };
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
function follow(feed: WeatherFeed, intervals = USUAL) {
  const stop = feed.subscribe(() => undefined, intervals);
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
    }, USUAL),
  );
  return steps;
}

function setVisibility(state: DocumentVisibilityState): void {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
  document.dispatchEvent(new Event("visibilitychange"));
}

/** Tells the page that the device has a network connection again. */
function reconnect(): void {
  window.dispatchEvent(new Event("online"));
}

async function passSeconds(seconds: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(seconds * 1000);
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

  it("asks less and less often while a service is down, but not Open-Meteo", async () => {
    load.mockImplementation(async function* () {
      yield await Promise.resolve(newWeather({ failedSources: ["acis"] }));
    });
    follow(createFeeds().feedFor(PLACE, AUTOMATIC), {
      ...USUAL,
      refreshHours: 24,
    });

    // The waits are 10, 20, 40, and 80 minutes.
    await passMinutes(149);
    expect(load).toHaveBeenCalledTimes(4);
    await passMinutes(1);
    expect(load).toHaveBeenCalledTimes(5);
  });

  it("starts with the first wait again after every service answered", async () => {
    const answers = [["acis"], ["acis"], [], ["acis"]] as const;
    let count = 0;
    load.mockImplementation(async function* () {
      const failedSources = answers[count] ?? [];
      count += 1;
      yield await Promise.resolve(newWeather({ failedSources }));
    });
    follow(createFeeds().feedFor(PLACE, AUTOMATIC));

    // The third answer is complete, and the fourth comes in the next hour.
    await passMinutes(75);
    expect(load).toHaveBeenCalledTimes(4);
    await passMinutes(9);
    expect(load).toHaveBeenCalledTimes(4);
    await passMinutes(1);
    expect(load).toHaveBeenCalledTimes(5);
  });

  it("goes on with the longer waits after Open-Meteo is back", async () => {
    let count = 0;
    load.mockImplementation(async function* () {
      count += 1;
      if (count === 3) {
        throw new Error("No answer");
      }
      yield await Promise.resolve(newWeather({ failedSources: ["acis"] }));
    });
    follow(createFeeds().feedFor(PLACE, AUTOMATIC), {
      ...USUAL,
      refreshHours: 24,
    });

    // The waits are 10 and 20 minutes, 10 without Open-Meteo, and then 40.
    await passMinutes(79);
    expect(load).toHaveBeenCalledTimes(4);
    await passMinutes(1);
    expect(load).toHaveBeenCalledTimes(5);
  });

  it("does not wait longer for a service that is down than for the next hour", async () => {
    vi.setSystemTime(new Date("2026-12-25T19:50:00Z"));
    load.mockImplementation(async function* () {
      yield await Promise.resolve(newWeather({ failedSources: ["acis"] }));
    });
    follow(createFeeds().feedFor(PLACE, AUTOMATIC), {
      ...USUAL,
      retryMinutes: 60,
    });

    await passMinutes(24);
    expect(load).toHaveBeenCalledTimes(1);
    await passMinutes(1);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("waits after a failure also when the page loads again", async () => {
    load.mockImplementation(async function* () {
      yield await Promise.resolve(newWeather({ failedSources: ["acis"] }));
    });
    const { stop } = follow(createFeeds().feedFor(PLACE, AUTOMATIC));
    await passMinutes(4);
    stop();

    follow(createFeeds().feedFor(PLACE, AUTOMATIC));
    await passMinutes(5);
    expect(load).toHaveBeenCalledTimes(1);
    await passMinutes(1);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("follows the shortest wait after a failure too", async () => {
    load.mockImplementation(() => {
      throw new Error("No answer");
    });
    const feed = createFeeds().feedFor(PLACE, AUTOMATIC);
    follow(feed, { ...USUAL, retryMinutes: 60 });
    follow(feed, { ...USUAL, retryMinutes: 5 });

    await passMinutes(4);
    expect(load).toHaveBeenCalledTimes(1);
    await passMinutes(1);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("waits as many hours as the card wants", async () => {
    // The first answer has the observations until 18:00.
    follow(createFeeds().feedFor(PLACE, AUTOMATIC), {
      ...USUAL,
      refreshHours: 6,
    });
    await passMinutes(5 * 60 + 14);
    expect(load).toHaveBeenCalledTimes(1);
    await passMinutes(1);
    expect(load).toHaveBeenCalledTimes(2);
    await passMinutes(6 * 60 - 1);
    expect(load).toHaveBeenCalledTimes(2);
    await passMinutes(1);
    expect(load).toHaveBeenCalledTimes(3);
  });

  it("waits as long after a failure as the card wants", async () => {
    load.mockImplementation(() => {
      throw new Error("No answer");
    });
    follow(createFeeds().feedFor(PLACE, AUTOMATIC), {
      ...USUAL,
      retryMinutes: 25,
    });

    await passMinutes(24);
    expect(load).toHaveBeenCalledTimes(1);
    await passMinutes(1);
    expect(load).toHaveBeenCalledTimes(2);
  });

  describe("when the device is online again", () => {
    const RARE: LoadIntervals = { refreshHours: 24, retryMinutes: 60 };

    function failOnce(): void {
      load.mockImplementationOnce(() => {
        throw new Error("No answer");
      });
    }

    it("asks after a moment instead of the wait after a failure", async () => {
      failOnce();
      const feed = createFeeds().feedFor(PLACE, AUTOMATIC);
      follow(feed, RARE);
      await passMinutes(20);
      expect(load).toHaveBeenCalledTimes(1);

      reconnect();
      await passSeconds(4);
      expect(load).toHaveBeenCalledTimes(1);
      await passSeconds(1);
      expect(load).toHaveBeenCalledTimes(2);
      expect(feed.hasFailed).toBe(false);
    });

    it("waits as usual when that attempt fails too", async () => {
      failOnce();
      failOnce();
      follow(createFeeds().feedFor(PLACE, AUTOMATIC), RARE);
      await passMinutes(20);
      reconnect();
      await passSeconds(5);
      expect(load).toHaveBeenCalledTimes(2);

      await passMinutes(59);
      expect(load).toHaveBeenCalledTimes(2);
      await passMinutes(1);
      expect(load).toHaveBeenCalledTimes(3);
    });

    it("does not delay an attempt that is due sooner", async () => {
      failOnce();
      follow(createFeeds().feedFor(PLACE, AUTOMATIC), RARE);
      await passSeconds(60 * 60 - 2);
      reconnect();
      await passSeconds(1);
      expect(load).toHaveBeenCalledTimes(1);
      await passSeconds(1);
      expect(load).toHaveBeenCalledTimes(2);
    });

    it("asks again when an attempt from before fails later", async () => {
      load.mockImplementationOnce(async function* () {
        yield await new Promise<Weather>((_resolve, reject) => {
          setTimeout(() => {
            reject(new Error("No answer"));
          }, MINUTE_MS);
        });
      });
      follow(createFeeds().feedFor(PLACE, AUTOMATIC), RARE);
      await passSeconds(30);
      reconnect();
      await passSeconds(29);
      expect(load).toHaveBeenCalledTimes(1);

      // The attempt fails after a second, and the feed asks again at once.
      await passSeconds(2);
      expect(load).toHaveBeenCalledTimes(2);
    });

    it("waits until somebody sees the page", async () => {
      failOnce();
      follow(createFeeds().feedFor(PLACE, AUTOMATIC), RARE);
      await passMinutes(1);
      setVisibility("hidden");
      reconnect();
      await passMinutes(10);
      expect(load).toHaveBeenCalledTimes(1);

      setVisibility("visible");
      await passMinutes(0);
      expect(load).toHaveBeenCalledTimes(2);
    });

    it("asks when a card comes back, but not without a card", async () => {
      // Home Assistant takes the dashboard off a page that is hidden for long.
      failOnce();
      const feed = createFeeds().feedFor(PLACE, AUTOMATIC);
      const { stop } = follow(feed, RARE);
      await passMinutes(1);
      stop();
      reconnect();
      await passMinutes(10);
      expect(load).toHaveBeenCalledTimes(1);

      follow(feed, RARE);
      await passMinutes(0);
      expect(load).toHaveBeenCalledTimes(2);
    });

    it("asks again also when only some of the services failed", async () => {
      load.mockImplementationOnce(async function* () {
        yield await Promise.resolve(newWeather({ failedSources: ["acis"] }));
      });
      const feed = createFeeds().feedFor(PLACE, AUTOMATIC);
      follow(feed, RARE);
      await passMinutes(20);
      expect(load).toHaveBeenCalledTimes(1);

      reconnect();
      await passSeconds(4);
      expect(load).toHaveBeenCalledTimes(1);
      await passSeconds(1);
      expect(load).toHaveBeenCalledTimes(2);
      expect(feed.weather?.failedSources).toEqual([]);
    });

    it("goes on with the longer waits when a service is still down", async () => {
      load.mockImplementation(async function* () {
        yield await Promise.resolve(newWeather({ failedSources: ["acis"] }));
      });
      follow(createFeeds().feedFor(PLACE, AUTOMATIC), {
        ...RARE,
        retryMinutes: 10,
      });
      await passMinutes(5);
      reconnect();
      await passSeconds(5);
      expect(load).toHaveBeenCalledTimes(2);

      await passMinutes(19);
      expect(load).toHaveBeenCalledTimes(2);
      await passMinutes(1);
      expect(load).toHaveBeenCalledTimes(3);
    });

    it("does not ask for weather that is still new", async () => {
      follow(createFeeds().feedFor(PLACE, AUTOMATIC), RARE);
      await passMinutes(20);
      reconnect();
      await passMinutes(20);
      expect(load).toHaveBeenCalledTimes(1);
    });
  });

  it("follows the card that waits the shortest, until it leaves", async () => {
    const feed = createFeeds().feedFor(PLACE, AUTOMATIC);
    follow(feed, { ...USUAL, refreshHours: 6 });
    await passMinutes(0);
    const { stop } = follow(feed);
    expect(load).toHaveBeenCalledTimes(1);

    await passMinutes(15);
    expect(load).toHaveBeenCalledTimes(2);

    // The last answer has the observations until 19:00.
    stop();
    await passMinutes(6 * 60 - 1);
    expect(load).toHaveBeenCalledTimes(2);
    await passMinutes(1);
    expect(load).toHaveBeenCalledTimes(3);
  });

  it("asks at once when the weather is too old for a new card", async () => {
    const feed = createFeeds().feedFor(PLACE, AUTOMATIC);
    follow(feed, { ...USUAL, refreshHours: 6 });
    await passMinutes(120);
    expect(load).toHaveBeenCalledTimes(1);

    follow(feed);
    await passMinutes(0);
    expect(load).toHaveBeenCalledTimes(2);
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

  it("asks at once when the user wants it, and then as usual", async () => {
    const feed = createFeeds().feedFor(PLACE, AUTOMATIC);
    follow(feed);
    // The usual updates are at 14:15 and 15:15.
    await passMinutes(30);
    expect(load).toHaveBeenCalledTimes(2);

    feed.refreshNow();
    await passMinutes(0);
    expect(load).toHaveBeenCalledTimes(3);
    expect(feed.weather?.loadedAt).toEqual(new Date("2026-12-25T19:30:00Z"));

    await passMinutes(44);
    expect(load).toHaveBeenCalledTimes(3);
    await passMinutes(1);
    expect(load).toHaveBeenCalledTimes(4);
  });

  it("does not ask twice when the user is impatient", async () => {
    load.mockImplementation(async function* () {
      await new Promise((resolve) => setTimeout(resolve, 2 * MINUTE_MS));
      yield newWeather();
    });
    const feed = createFeeds().feedFor(PLACE, AUTOMATIC);
    follow(feed);

    feed.refreshNow();
    await passMinutes(1);
    feed.refreshNow();
    expect(load).toHaveBeenCalledTimes(1);

    await passMinutes(1);
    feed.refreshNow();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("starts with the first wait again after the user asked", async () => {
    load.mockImplementation(async function* () {
      yield await Promise.resolve(newWeather({ failedSources: ["acis"] }));
    });
    const feed = createFeeds().feedFor(PLACE, AUTOMATIC);
    follow(feed, { ...USUAL, refreshHours: 24 });
    await passMinutes(30);
    expect(load).toHaveBeenCalledTimes(3);

    feed.refreshNow();
    await passMinutes(9);
    expect(load).toHaveBeenCalledTimes(4);
    await passMinutes(1);
    expect(load).toHaveBeenCalledTimes(5);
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
